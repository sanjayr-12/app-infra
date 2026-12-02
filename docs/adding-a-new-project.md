# Adding a Project

## Integration Steps

1. Choose an `app-slug` matching `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`.
2. Add `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` to the repository's Actions settings (see [GitHub Actions Setup](github-actions-setup.md)).
3. Add a workflow with an isolated `build` job (uploads temporary artifact with `retention-days: 1`) and a `main`-only `publish` job calling `sanjayr-12/app-infra/actions/r2-publish@<COMMIT_SHA>`.

## Templates

- React Native Android: [examples/react-native-android.yml](../examples/react-native-android.yml)
- Flutter Android: [examples/flutter-android.yml](../examples/flutter-android.yml)
- Go binary: [examples/go-binary.yml](../examples/go-binary.yml)

For desktop or other stacks (Electron, Tauri, Rust, Python), point `artifact-path`, `platform`, `artifact-type`, `arch`, and `content-type` at the produced file:

```yaml
- name: Publish desktop build
  uses: sanjayr-12/app-infra/actions/r2-publish@<COMMIT_SHA>
  with:
    app-name: My Desktop Tool
    app-slug: my-desktop-tool
    platform: linux
    artifact-type: appimage
    artifact-path: ./artifacts/MyTool-x86_64.AppImage
    version: 0.4.0
    build-id: ${{ github.run_id }}-${{ github.run_attempt }}
    content-type: application/octet-stream
    arch: x86_64
  env:
    R2_ACCOUNT_ID: ${{ vars.R2_ACCOUNT_ID }}
    R2_BUCKET: ${{ vars.R2_BUCKET }}
    R2_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
    R2_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
```
