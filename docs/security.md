# Security Model

## Repository Boundaries

- `app-infra` is public and contains no Cloudflare Account IDs, API tokens, R2 keys, Access team domains, Access AUD tags, or private domains.
- `.gitignore` excludes `.env*`, `.dev.vars*`, local Wrangler state, keys, and binary build files.
- [`.github/workflows/security.yml`](../.github/workflows/security.yml) runs Gitleaks across commit history on pushes and pull requests using [`.gitleaks.toml`](../.gitleaks.toml).

## CI/CD Isolation

- Application `build` jobs run without R2 secrets.
- `publish` jobs run only on trusted `main` builds, skip source checkout, download the temporary build artifact (`retention-days: 1`), and execute [`actions/r2-publish`](../actions/r2-publish/README.md).
- `actions/r2-publish` invokes `aws` via `execFileSync` (no shell interpolation), passes credentials only via child-process environment variables, and redacts credential substrings from error output.
- Third-party GitHub Actions are pinned to full-length commit SHAs.

## Storage & Runtime Protection

- The R2 bucket is private (public access, `r2.dev`, and public custom domains disabled) and uses a bucket-scoped **Object Read & Write** token for CI uploads.
- Uploads refuse overwrites for existing `buildId` directories by default (`allow-overwrite: false`).
- `worker/src/auth/access.ts` verifies `Cf-Access-Jwt-Assertion` on every API and asset route (`run_worker_first: true`) using `jose` (`createRemoteJWKSet`, `issuer`, `audience`, and expiration) and fails closed (`401` / `403` / `503`).
- `ctx.access` is not used because Cloudflare Workers with Static Assets do not propagate `ctx.access` through the internal asset router.
- All API routes are read-only; artifact downloads resolve paths solely from validated `manifest.json` metadata and return generic error payloads without stack traces or internal identifiers.

## Operational Scope

- Enable Cloudflare Access on `*.workers.dev` (or disable `workers_dev` once bound to a custom domain).
- Private repositories on GitHub Free do not support GitHub Environments; use repository secrets gated strictly on `main` inside the `publish` job.
- Automated checks (`gitleaks`, `workerd` runtime tests, JWT rejection tests) verify controls as tested and do not guarantee zero risk.
