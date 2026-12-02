# Architecture

## Overview

```text
App Repo (GitHub Actions)
  ├─ build job (no R2 secrets) ──► temporary Actions artifact
  └─ publish job (main only)  ──► actions/r2-publish ──► Private R2 (app-builds)
                                                             │
Phone / Desktop Browser                                      │ R2 Binding (BUILDS)
  └─ Cloudflare Access ──► Cloudflare Worker (Hono + jose) ◄─┘
                              └─ Static Assets (Next.js + shadcn/ui)
```

## Storage Layout

Objects are stored in a private R2 bucket under immutable build prefixes:

```text
apps/{appSlug}/builds/{buildId}/{filename}
apps/{appSlug}/builds/{buildId}/manifest.json
```

- `manifest.json` (`schemaVersion: 1`) is written only after the artifact upload completes.
- Compact ASCII-safe summary fields are attached to `manifest.json` via `x-amz-meta-*` (`customMetadata`), allowing `GET /api/apps` and `GET /api/apps/:appSlug/builds` to sort newest-first and paginate via `R2Bucket.list()` without reading every manifest body.
- When `customMetadata` is absent, the storage service falls back to reading and validating the JSON body.
- Artifacts missing `manifest.json` (and manifests whose artifact key is missing) are excluded from listings.

## API & Frontend Routing

- **Static export (`dashboard/out/`):** Built with Next.js `output: "export"` and served via the Worker `ASSETS` binding on the same origin. Dynamic app pages route via `/app?slug=<appSlug>` so new apps work without rebuilding the frontend.
- **Worker (`worker/`):** Enforces Cloudflare Access JWT verification on every request (`assets.run_worker_first: true`), serves read-only JSON endpoints (`/api/health`, `/api/apps`, `/api/apps/:appSlug/builds`, `/api/apps/:appSlug/builds/:buildId`), and streams artifact bodies directly from R2 with HTTP `Range` (`206`) support.
