# Adding a Project

## Integration Steps

1. Choose an `app-slug` matching `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`.
2. Add `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` to the repository's Actions settings (see [GitHub Actions Setup](github-actions-setup.md)).
3. Add a workflow with an isolated `build` job (uploads temporary artifact with `retention-days: 1`) and a default-branch `publish` job calling `sanjayr-12/app-infra/actions/r2-publish@873d8e45564da4eae1973ed986630565bbd71bd7`.

## Templates

- React Native Android: [examples/react-native-android.yml](../examples/react-native-android.yml)
- Flutter Android: [examples/flutter-android.yml](../examples/flutter-android.yml)
- Go binary: [examples/go-binary.yml](../examples/go-binary.yml)

## Reusable Agent Prompt (`AGENTS.md` / Prompt Template)

Copy the block below into any application repository's `AGENTS.md` (or paste it directly to a coding agent) to set up build-and-publish automatically:

````markdown
## App Distribution Workflow (`sanjayr-12/app-infra`)

Configure this repository to build and publish release artifacts to the private Cloudflare R2 distribution dashboard using `sanjayr-12/app-infra`.

### Rules
1. Do NOT write or duplicate custom R2 upload scripts. Always use:
   `sanjayr-12/app-infra/actions/r2-publish@873d8e45564da4eae1973ed986630565bbd71bd7`
2. Never pass `R2_*` secrets or variables to the `build` job.
3. Never commit R2 credentials, keystores, `.env*`, or build artifacts to Git.
4. Keep the `publish` job strictly gated to the repository's default branch (`push` and `workflow_dispatch`), without `actions/checkout` and without `pull_request_target`.
5. Optimize for GitHub Free limits (2,000 min/month, 500 MB artifact storage):
   - Use `ubuntu-latest` for Android, Linux, and Go builds.
   - Set `retention-days: 1` on `actions/upload-artifact`.
   - Use `concurrency` (`cancel-in-progress: ${{ github.ref != 'refs/heads/<default-branch>' }}`), `paths-ignore` (`docs/**`, `*.md`), and dependency caching.
   - For Android test/personal APKs (React Native / Flutter), target `arm64-v8a` (`-PreactNativeArchitectures=arm64-v8a` or `--target-platform android-arm64`) unless universal APKs are explicitly requested.
6. Pin all third-party GitHub Actions to full-length commit SHAs:
   - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1)
   - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (v7.2.0)
   - `actions/setup-java@d1374f8ac74474200d16ef8ecee22c7ae7a51880` (v6.3.0)
   - `gradle/actions/setup-gradle@8da46b539cd8fe6ab27ca75128919a18d757604c` (v6.4.1)
   - `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9` (v7.0.2)
   - `actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333` (v8.0.2)
   - `subosito/flutter-action@1a449444c387b1966244ae4d4f8c696479add0b2` (v2.23.0)
   - `actions/setup-go@d8cbb8045d7f43706b9177cceb36c1f91a6644d5` (v7.1.0)

### Tasks to Execute
1. Detect this repository's stack (React Native / Expo / Flutter / Go / desktop), default branch name, version source (`package.json`, `pubspec.yaml`, etc.), and build output file path. Derive a clean `app-name` and lowercase hyphenated `app-slug`.
2. For Android apps, verify `android/app/build.gradle(.kts)` release signing works in CI without committing keystores (preserve existing signing or use Gradle release signing via GitHub Secrets if already configured).
3. Create `.github/workflows/release-build.yml` with separate `build` and `publish` jobs, passing:
   - `vars.R2_ACCOUNT_ID`, `vars.R2_BUCKET`
   - `secrets.R2_ACCESS_KEY_ID`, `secrets.R2_SECRET_ACCESS_KEY`
   - `commit-message: ${{ github.event.head_commit.message }}`
   - `build-id: ${{ github.run_id }}-${{ github.run_attempt }}`
4. Validate the generated YAML syntax and run `gh variable list` / `gh secret list` (if `gh` is available) to report which of `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` still need to be added on GitHub.
````
