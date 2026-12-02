# `app-infra`

Application build distribution platform backed by GitHub Actions, private Cloudflare R2 storage, Cloudflare Workers, Cloudflare Access, and a Next.js + shadcn/ui dashboard.

## Components

1. **[`actions/r2-publish/`](actions/r2-publish/README.md)** — Composite GitHub Action that hashes a built artifact, uploads it to a private R2 bucket via S3-compatible API, and writes `manifest.json` (`schemaVersion: 1`) with `x-amz-meta-*` summary metadata.
2. **`worker/`** — TypeScript + Hono Worker serving `/api/*` and static dashboard assets (`ASSETS`) behind Cloudflare Access JWT verification (`jose`), with R2 streaming and HTTP `Range` support.
3. **`dashboard/`** — Dark-first, mobile-first Next.js (`output: "export"`) + Tailwind CSS + shadcn/ui web application.

## Local Checks

```sh
node --test actions/r2-publish/tests/publish.test.mjs

cd dashboard && npm ci && npm run typecheck && npm test && npm run build

cd ../worker && npm ci && npm run types && npm run typecheck && npm test && npm run deploy:dry-run
```

## Documentation

- [Architecture](docs/architecture.md)
- [Security Model](docs/security.md)
- [Cloudflare Setup](docs/cloudflare-setup.md)
- [GitHub Actions Setup](docs/github-actions-setup.md)
- [Adding a Project](docs/adding-a-new-project.md)
- [Agent Compatibility (`AGENTS.md`)](AGENTS.md)

## License

[MIT](LICENSE)
