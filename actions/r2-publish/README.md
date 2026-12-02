# `r2-publish`

Composite GitHub Action that uploads an application artifact and a schema-versioned `manifest.json` to a private Cloudflare R2 bucket via R2's S3-compatible API.

## Usage

```yaml
- name: Publish application build
  uses: sanjayr-12/app-infra/actions/r2-publish@873d8e45564da4eae1973ed986630565bbd71bd7
  with:
    app-name: My Awesome App
    app-slug: my-awesome-app
    platform: android
    artifact-type: apk
    artifact-path: ./artifacts/app-release.apk
    version: 1.0.0
    build-id: ${{ github.run_id }}-${{ github.run_attempt }}
    content-type: application/vnd.android.package-archive
    arch: arm64-v8a
    commit-message: ${{ github.event.head_commit.message }}
  env:
    R2_ACCOUNT_ID: ${{ vars.R2_ACCOUNT_ID }}
    R2_BUCKET: ${{ vars.R2_BUCKET }}
    R2_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
    R2_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
```

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `app-name` | Yes | — | Display name |
| `app-slug` | Yes | — | Identifier (`^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`) |
| `platform` | Yes | — | Target platform (`android`, `ios`, `linux`, `windows`, `macos`, `web`) |
| `artifact-type` | Yes | — | Artifact format (`apk`, `aab`, `ipa`, `binary`, `zip`, etc.) |
| `artifact-path` | Yes | — | Local path to built artifact |
| `version` | Yes | — | Application version |
| `build-id` | Yes | — | Unique build identifier (`/` and `..` disallowed) |
| `content-type` | Yes | — | MIME type |
| `filename` | No | Artifact basename | Stored filename (cannot be `manifest.json`) |
| `bucket` | No | `env.R2_BUCKET` | Target R2 bucket name |
| `arch` | No | `""` | Architecture/ABI (e.g., `arm64-v8a`, `universal`, `amd64`) |
| `commit-message` | No | `""` | First-line commit summary |
| `notes` | No | `""` | Release notes |
| `allow-overwrite` | No | `"false"` | Set `"true"` to allow overwriting an existing `build-id` |

## Environment Variables

- `R2_ACCOUNT_ID` (required)
- `R2_ACCESS_KEY_ID` (required)
- `R2_SECRET_ACCESS_KEY` (required)
- `R2_BUCKET` (required unless `with.bucket` is set)

## Outputs

| Output | Value |
| --- | --- |
| `object-key` | `apps/{appSlug}/builds/{buildId}/{filename}` |
| `manifest-key` | `apps/{appSlug}/builds/{buildId}/manifest.json` |
| `sha256` | Hex SHA-256 digest of the artifact |
| `size-bytes` | Artifact size in bytes |

## Tests

```sh
node --test actions/r2-publish/tests/publish.test.mjs
```
