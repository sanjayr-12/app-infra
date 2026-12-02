# AGENTS.md

Guidance for AI coding agents working in this repository (`app-infra`) or integrating consuming application repositories with it.

## 1. Repository Architecture

This repository implements a zero-database, \$0/free-tier-compatible application distribution platform:

1. **Reusable R2 Publishing Action (`actions/r2-publish/`)**
   - Composite GitHub Action (`action.yml` + `scripts/publish.mjs`).
   - Validates inputs, hashes and sizes any built artifact, uploads the artifact to a private Cloudflare R2 bucket via R2's S3-compatible API (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`), and writes `manifest.json` (plus `x-amz-meta-*` summary metadata) only after the artifact succeeds.
   - Completely decoupled from how applications are built.

2. **Cloudflare Worker Backend (`worker/`)**
   - TypeScript + Hono Worker running on Cloudflare Workers with Static Assets (`run_worker_first: true`) and an R2 binding (`BUILDS`).
   - Enforces Cloudflare Access JWT validation (`Cf-Access-Jwt-Assertion` verified via `jose` JWKS) fail-closed on **every** API and frontend asset route.
   - Read-only API: lists applications and builds from R2 manifests, validates manifest schemas, and streams artifacts directly from R2 (with HTTP `Range` support).

3. **Distribution Dashboard (`dashboard/`)**
   - Dark-first, mobile-first Next.js App Router (`output: "export"`) + Tailwind CSS + shadcn/ui static web app served through the Worker's `ASSETS` binding on the same origin.
   - Routes app detail views via `/app?slug=<appSlug>` so static export works dynamically for future apps without rebuilding the dashboard.

## 2. R2 Object-Key Convention

All objects live in a **private** R2 bucket (suggested name: `app-builds`) with no public access, no `r2.dev` URL, and no public custom domain:

```text
apps/{appSlug}/builds/{buildId}/{filename}
apps/{appSlug}/builds/{buildId}/manifest.json
```

Rules:
- Never overwrite previous builds for the same application; each build uses a unique `{buildId}` (for example `${{ github.run_id }}-${{ github.run_attempt }}`).
- `{filename}` must never equal `manifest.json` and must never contain `/` or `..`.
- Artifacts lacking a valid `manifest.json` (or manifests whose artifact object is missing) are treated as incomplete/orphaned and excluded from dashboard listings.

## 3. Manifest Schema (`schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "app": {
    "name": "My Awesome App",
    "slug": "my-awesome-app"
  },
  "build": {
    "id": "1001-1",
    "version": "1.0.0",
    "platform": "android",
    "artifactType": "apk",
    "filename": "app-release.apk",
    "sizeBytes": 44040192,
    "contentType": "application/vnd.android.package-archive",
    "sha256": "<hex-sha256>",
    "arch": "arm64-v8a"
  },
  "source": {
    "repository": "owner/repo",
    "branch": "main",
    "commit": "<commit-sha>",
    "commitMessage": "Optional first-line summary",
    "workflowRunId": "1001",
    "workflowRunNumber": 12,
    "runAttempt": 1
  },
  "notes": "Optional release notes",
  "createdAt": "2026-12-02T10:00:00Z"
}
```

### Backward Compatibility Rules
- Never break reading existing `schemaVersion: 1` manifests.
- Only add optional fields to `schemaVersion: 1` or introduce explicit handling for `schemaVersion: 2+` alongside v1 support in `worker/src/services/manifest.ts`.
- Keep `x-amz-meta-*` summary metadata on `manifest.json` synchronized with `manifest.ts` so `list()` pagination avoids N+1 reads.

## 4. Worker Authentication & Security Requirements

- **Every** route (both `/api/*` and static dashboard HTML/JS/CSS via `assets.run_worker_first: true`) must verify `Cf-Access-Jwt-Assertion` before serving content.
- Do **not** rely on `ctx.access` — Cloudflare Workers with Static Assets do not pass `ctx.access` through the internal asset router.
- Verify JWT signature, `issuer` (`ACCESS_TEAM_DOMAIN`), `audience` (`ACCESS_POLICY_AUD`), and expiration using `jose`. Fail closed (`401`/`403`/`503`) if configuration or token verification fails.
- Do **not** add unauthenticated upload, delete, arbitrary object-key fetch, or signed-URL bypass endpoints.
- Generate `Env` types with `npm run types` (`wrangler types`) after changing `worker/wrangler.jsonc`; never hand-write `interface Env`.

## 5. Secret-Handling Rules (Public Repository)

This repository is **PUBLIC**. Never commit, log, or expose:
- Cloudflare API tokens, R2 Access Key IDs, or R2 Secret Access Keys.
- Real Cloudflare Account IDs, personal emails, Access team domains, Access `AUD` tags, or private `workers.dev`/custom domains.
- `.env`, `.env.*`, `.dev.vars`, `.dev.vars.*`, local `.wrangler/` state, or binary build outputs (`.apk`, `.aab`, `.zip`, etc.).
- Never use `printenv`, `env`, `set -x`, `echo "$SECRET"`, `aws configure list`, or `curl -v` with sensitive headers in scripts or workflows.
- Always isolate build jobs (no R2 credentials) from publish jobs (main branch only, no untrusted checkout).

## 6. How to Test Locally

```sh
# 1. Publishing action tests (mocked AWS S3 CLI execution)
node --test actions/r2-publish/tests/publish.test.mjs

# 2. Dashboard build, typecheck, and UI tests
cd dashboard && npm ci && npm run typecheck && npm test && npm run build

# 3. Worker type generation, typecheck, workerd tests, and dry-run bundle check
cd ../worker && npm ci && npm run types && npm run typecheck && npm test && npm run deploy:dry-run
```

## 7. How to Integrate a New Application

See [docs/adding-a-new-project.md](docs/adding-a-new-project.md) and [examples/react-native-android.yml](examples/react-native-android.yml). Always keep build toolchains inside the application repository and invoke `actions/r2-publish` in a separate `publish` job.

## 8. Mandatory Agent Rules

1. **Never introduce hardcoded credentials** or personal account configuration into source files, workflows, or examples.
2. **Never expose private R2 objects** via public buckets, `r2.dev` URLs, public custom domains, or unauthenticated Worker routes.
3. **Never create a new upload mechanism** when the existing `actions/r2-publish` action is sufficient.
4. **Never duplicate the publishing implementation** across application repositories.
5. **Preserve manifest compatibility** across schema versions.
6. **Keep platform-specific build logic in the application repository** (`actions/r2-publish` only publishes an existing file).
7. **Use the shared publishing action** for artifact delivery from isolated `publish` jobs.
8. **Keep all sensitive configuration outside the public source repository** (Wrangler secrets, `.dev.vars`, and consuming repository GitHub secrets/environments).
