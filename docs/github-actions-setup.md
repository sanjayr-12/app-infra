# GitHub Actions Setup

## Job Isolation Pattern

```text
push / PR ──► [build: no R2 secrets] ──► Actions artifact (retention-days: 1)
                                                  │
main only ──► [publish: no checkout] ─────────────┴──► sanjayr-12/app-infra/actions/r2-publish
```

## Consuming Repository Variables & Secrets

Configure these in each application repository under **Settings → Secrets and variables → Actions** (or inside a `main`-restricted `r2-production` Environment on public / Pro+ repos):

- **Variables:** `R2_ACCOUNT_ID`, `R2_BUCKET`
- **Secrets:** `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`

> On GitHub Free **private** repositories, Environments are unavailable—store them as repository variables/secrets and keep `if: github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch')` on the `publish` job without exposing secrets to `build` or PRs.

## Free-Tier Quota Tips (2,000 min/month, 500 MB Storage)

- Set `retention-days: 1` on temporary `actions/upload-artifact` handoffs.
- Use `ubuntu-latest` for Android, Go, and Linux builds (Windows and macOS consume allowance at higher rates).
- Enable Gradle/Node caching (`gradle/actions/setup-gradle`, `actions/setup-node` `cache: npm`), `paths-ignore` for docs, and `concurrency` cancellation on non-`main` branches.
- For personal Android test builds, target `arm64-v8a` only (`-PreactNativeArchitectures=arm64-v8a` or `--target-platform android-arm64`) to reduce build time and APK size.

## Pinned Action SHAs

| Action | Version | Commit SHA |
| --- | --- | --- |
| `actions/checkout` | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node` | `v7.2.0` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/setup-java` | `v6.3.0` | `d1374f8ac74474200d16ef8ecee22c7ae7a51880` |
| `actions/upload-artifact` | `v7.0.2` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `actions/download-artifact` | `v8.0.2` | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| `actions/cache` | `v6.1.0` | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |
| `gradle/actions/setup-gradle` | `v6.4.1` | `8da46b539cd8fe6ab27ca75128919a18d757604c` |
| `subosito/flutter-action` | `v2.23.0` | `1a449444c387b1966244ae4d4f8c696479add0b2` |
| `actions/setup-go` | `v7.1.0` | `d8cbb8045d7f43706b9177cceb36c1f91a6644d5` |
| `gitleaks/gitleaks-action` | `v3.0.0` | `e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e` |
