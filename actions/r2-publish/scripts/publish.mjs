import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const APP_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const BUILD_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TOKEN_RE = /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]?$/;
const BUCKET_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const ACCOUNT_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MIME_TYPE_RE = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i;
const SAFE_FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

function sanitizeText(value, maxLength) {
  return String(value ?? "")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Masks and strips sensitive credential strings from logs or thrown error messages.
 */
export function redactSecrets(message, secrets = []) {
  let output = String(message ?? "");
  for (const secret of secrets) {
    if (secret && secret.length >= 4) {
      output = output.split(secret).join("[REDACTED]");
    }
  }
  return output;
}

/**
 * Validates all action inputs and required R2 environment variables.
 */
export function validateConfig(env) {
  const accountId = (env.R2_ACCOUNT_ID ?? "").trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY ?? "").trim();
  const bucket = ((env.INPUT_BUCKET ?? "").trim() || (env.R2_BUCKET ?? "").trim());

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing required R2 credentials in environment (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)."
    );
  }
  if (!ACCOUNT_ID_RE.test(accountId)) {
    throw new Error("Invalid R2_ACCOUNT_ID format.");
  }
  if (!bucket || !BUCKET_RE.test(bucket)) {
    throw new Error(
      "Invalid or missing target bucket name (provide bucket input or R2_BUCKET env var; 3-63 lowercase letters, digits, or hyphens)."
    );
  }

  const appName = sanitizeText(env.INPUT_APP_NAME, 120);
  const appSlug = (env.INPUT_APP_SLUG ?? "").trim();
  const platform = (env.INPUT_PLATFORM ?? "").trim().toLowerCase();
  const artifactType = (env.INPUT_ARTIFACT_TYPE ?? "").trim().toLowerCase();
  const artifactPath = (env.INPUT_ARTIFACT_PATH ?? "").trim();
  const version = sanitizeText(env.INPUT_VERSION, 64);
  const buildId = (env.INPUT_BUILD_ID ?? "").trim();
  const contentType = (env.INPUT_CONTENT_TYPE ?? "").trim();
  const rawFilename = (env.INPUT_FILENAME ?? "").trim();
  const arch = sanitizeText(env.INPUT_ARCH, 64);
  const firstCommitLine = String(env.INPUT_COMMIT_MESSAGE ?? "").split(/\r?\n/, 1)[0] ?? "";
  const commitMessage = sanitizeText(firstCommitLine, 200);
  const notes = sanitizeText(env.INPUT_NOTES, 500);
  const allowOverwriteRaw = (env.INPUT_ALLOW_OVERWRITE ?? "false").trim().toLowerCase();

  if (!appName) {
    throw new Error("Missing required input: app-name.");
  }
  if (!APP_SLUG_RE.test(appSlug)) {
    throw new Error(
      "Invalid input app-slug: must be 1-63 characters using lowercase letters, digits, or hyphens (cannot start or end with a hyphen)."
    );
  }
  if (!TOKEN_RE.test(platform)) {
    throw new Error("Invalid input platform: must match ^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]?$.");
  }
  if (!TOKEN_RE.test(artifactType)) {
    throw new Error("Invalid input artifact-type: must match ^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]?$.");
  }
  if (!artifactPath) {
    throw new Error("Missing required input: artifact-path.");
  }
  if (!version) {
    throw new Error("Missing required input: version.");
  }
  if (!BUILD_ID_RE.test(buildId) || buildId.includes("..")) {
    throw new Error(
      "Invalid input build-id: must be 1-128 characters using letters, digits, dots, underscores, or hyphens without '..'."
    );
  }
  if (!MIME_TYPE_RE.test(contentType)) {
    throw new Error("Invalid input content-type: expected a valid MIME type such as application/octet-stream.");
  }
  if (allowOverwriteRaw !== "true" && allowOverwriteRaw !== "false") {
    throw new Error('Invalid input allow-overwrite: must be "true" or "false".');
  }

  const resolvedArtifactPath = path.resolve(artifactPath);
  const candidateFilename = rawFilename || path.basename(resolvedArtifactPath);
  const filename = candidateFilename.trim();
  if (
    !SAFE_FILENAME_RE.test(filename) ||
    filename.includes("..") ||
    filename === "manifest.json"
  ) {
    throw new Error(
      "Invalid artifact filename: must be a single safe filename (letters, digits, '.', '_', '-') and cannot be manifest.json."
    );
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    appName,
    appSlug,
    platform,
    artifactType,
    artifactPath: resolvedArtifactPath,
    version,
    buildId,
    contentType,
    filename,
    arch: arch || undefined,
    commitMessage: commitMessage || undefined,
    notes: notes || undefined,
    allowOverwrite: allowOverwriteRaw === "true",
  };
}

/**
 * Verifies the artifact exists as a non-empty regular file and computes sizeBytes + SHA-256.
 */
export async function inspectArtifact(filePath) {
  let stats;
  try {
    stats = await fs.promises.stat(filePath);
  } catch {
    throw new Error(`Artifact file does not exist or is unreadable: ${path.basename(filePath)}`);
  }

  if (!stats.isFile()) {
    throw new Error(`Artifact path is not a regular file: ${path.basename(filePath)}`);
  }
  if (stats.size <= 0) {
    throw new Error(`Artifact file is empty (0 bytes): ${path.basename(filePath)}`);
  }

  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", resolve);
    stream.on("error", reject);
  });

  return {
    sizeBytes: stats.size,
    sha256: hash.digest("hex"),
  };
}

/**
 * Builds the canonical schemaVersion 1 manifest object from inputs and CI metadata.
 */
export function buildManifest({ config, artifact, env, createdAt }) {
  const runNumberRaw = Number.parseInt((env.GITHUB_RUN_NUMBER ?? "").trim(), 10);
  const runAttemptRaw = Number.parseInt((env.GITHUB_RUN_ATTEMPT ?? "").trim(), 10);

  const build = {
    id: config.buildId,
    version: config.version,
    platform: config.platform,
    artifactType: config.artifactType,
    filename: config.filename,
    sizeBytes: artifact.sizeBytes,
    contentType: config.contentType,
    sha256: artifact.sha256,
  };
  if (config.arch) {
    build.arch = config.arch;
  }

  const source = {
    repository: sanitizeText(env.GITHUB_REPOSITORY, 140) || "unknown/unknown",
    branch: sanitizeText(env.GITHUB_REF_NAME, 120) || "unknown",
    commit: sanitizeText(env.GITHUB_SHA, 64) || "unknown",
    workflowRunId: sanitizeText(env.GITHUB_RUN_ID, 64) || "local",
    workflowRunNumber: Number.isFinite(runNumberRaw) && runNumberRaw > 0 ? runNumberRaw : 1,
    runAttempt: Number.isFinite(runAttemptRaw) && runAttemptRaw > 0 ? runAttemptRaw : 1,
  };
  if (config.commitMessage) {
    source.commitMessage = config.commitMessage;
  }

  const manifest = {
    schemaVersion: 1,
    app: {
      name: config.appName,
      slug: config.appSlug,
    },
    build,
    source,
    createdAt,
  };
  if (config.notes) {
    manifest.notes = config.notes;
  }

  return manifest;
}

/**
 * Encodes compact ASCII-safe R2 custom metadata attached to manifest.json
 * so the Worker can list and sort builds without N+1 object GET calls.
 */
export function buildManifestS3Metadata(manifest) {
  const pairs = [
    ["schema-version", String(manifest.schemaVersion)],
    ["app-slug", manifest.app.slug],
    ["app-name", encodeURIComponent(manifest.app.name)],
    ["build-id", manifest.build.id],
    ["version", encodeURIComponent(manifest.build.version)],
    ["platform", manifest.build.platform],
    ["artifact-type", manifest.build.artifactType],
    ["filename", encodeURIComponent(manifest.build.filename)],
    ["size-bytes", String(manifest.build.sizeBytes)],
    ["content-type", encodeURIComponent(manifest.build.contentType)],
    ["sha256", manifest.build.sha256],
    ["created-at", encodeURIComponent(manifest.createdAt)],
    ["branch", encodeURIComponent(manifest.source.branch)],
    ["commit", encodeURIComponent(manifest.source.commit)],
  ];
  if (manifest.build.arch) {
    pairs.push(["arch", encodeURIComponent(manifest.build.arch)]);
  }
  if (manifest.source.commitMessage) {
    pairs.push(["commit-message", encodeURIComponent(manifest.source.commitMessage.slice(0, 140))]);
  }
  return pairs.map(([k, v]) => `${k}=${v}`).join(",");
}

function defaultExecAws(args, awsEnv) {
  try {
    const stdout = execFileSync("aws", args, {
      env: awsEnv,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout: stdout ?? "", stderr: "" };
  } catch (err) {
    return {
      status: typeof err?.status === "number" ? err.status : 1,
      stdout: String(err?.stdout ?? ""),
      stderr: String(err?.stderr ?? err?.message ?? "aws command failed"),
    };
  }
}

function writeOutputs(outputPath, outputs) {
  if (!outputPath) {
    return;
  }
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
  fs.appendFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
}

/**
 * Executes the complete validate -> hash -> upload artifact -> upload manifest -> output workflow.
 */
export async function runPublish({
  env = process.env,
  execAws = defaultExecAws,
  now = () => new Date().toISOString(),
  log = console.log,
} = {}) {
  const config = validateConfig(env);
  const secrets = [config.accessKeyId, config.secretAccessKey, config.accountId];
  const endpointUrl = `https://${config.accountId}.r2.cloudflarestorage.com`;

  const awsEnv = {
    PATH: env.PATH ?? "",
    HOME: env.HOME ?? os.tmpdir(),
    TMPDIR: env.TMPDIR ?? os.tmpdir(),
    TEMP: env.TEMP ?? os.tmpdir(),
    TMP: env.TMP ?? os.tmpdir(),
    AWS_ACCESS_KEY_ID: config.accessKeyId,
    AWS_SECRET_ACCESS_KEY: config.secretAccessKey,
    AWS_DEFAULT_REGION: "auto",
    AWS_REGION: "auto",
    AWS_EC2_METADATA_DISABLED: "true",
    AWS_PAGER: "",
  };

  const artifact = await inspectArtifact(config.artifactPath);
  const objectKey = `apps/${config.appSlug}/builds/${config.buildId}/${config.filename}`;
  const manifestKey = `apps/${config.appSlug}/builds/${config.buildId}/manifest.json`;

  if (!config.allowOverwrite) {
    const headResult = execAws(
      [
        "s3api",
        "head-object",
        "--bucket",
        config.bucket,
        "--key",
        manifestKey,
        "--endpoint-url",
        endpointUrl,
        "--region",
        "auto",
        "--no-cli-pager",
      ],
      awsEnv
    );

    if (headResult.status === 0) {
      throw new Error(
        `Build manifest already exists for ${config.appSlug}/${config.buildId}; refusing to overwrite existing build.`
      );
    }

    const combinedErr = `${headResult.stderr}\n${headResult.stdout}`;
    if (!/\b404\b|Not Found|NoSuchKey/i.test(combinedErr)) {
      throw new Error(
        `Failed to verify existing build status in R2: ${redactSecrets(combinedErr, secrets).trim()}`
      );
    }
  }

  const createdAt = now();
  const manifest = buildManifest({ config, artifact, env, createdAt });
  const manifestMetadata = buildManifestS3Metadata(manifest);
  const artifactMetadata = `sha256=${artifact.sha256},app-slug=${config.appSlug},build-id=${config.buildId}`;

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "r2-publish-"));
  const manifestFilePath = path.join(tempDir, "manifest.json");

  try {
    fs.writeFileSync(manifestFilePath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

    const artifactUpload = execAws(
      [
        "s3",
        "cp",
        config.artifactPath,
        `s3://${config.bucket}/${objectKey}`,
        "--endpoint-url",
        endpointUrl,
        "--region",
        "auto",
        "--content-type",
        config.contentType,
        "--metadata-directive",
        "REPLACE",
        "--metadata",
        artifactMetadata,
        "--no-progress",
        "--no-cli-pager",
      ],
      awsEnv
    );

    if (artifactUpload.status !== 0) {
      throw new Error(
        `Artifact upload failed: ${redactSecrets(artifactUpload.stderr || artifactUpload.stdout, secrets).trim()}`
      );
    }

    const manifestUpload = execAws(
      [
        "s3",
        "cp",
        manifestFilePath,
        `s3://${config.bucket}/${manifestKey}`,
        "--endpoint-url",
        endpointUrl,
        "--region",
        "auto",
        "--content-type",
        "application/json; charset=utf-8",
        "--metadata-directive",
        "REPLACE",
        "--metadata",
        manifestMetadata,
        "--no-progress",
        "--no-cli-pager",
      ],
      awsEnv
    );

    if (manifestUpload.status !== 0) {
      throw new Error(
        `Manifest upload failed after artifact upload: ${redactSecrets(
          manifestUpload.stderr || manifestUpload.stdout,
          secrets
        ).trim()}`
      );
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const outputs = {
    "object-key": objectKey,
    "manifest-key": manifestKey,
    sha256: artifact.sha256,
    "size-bytes": String(artifact.sizeBytes),
  };

  writeOutputs(env.GITHUB_OUTPUT, outputs);
  log(
    `Published ${config.appSlug} build ${config.buildId} (${artifact.sizeBytes} bytes, sha256:${artifact.sha256.slice(
      0,
      12
    )}...)`
  );

  return { outputs, manifest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runPublish().catch((error) => {
    const secrets = [
      process.env.R2_ACCESS_KEY_ID,
      process.env.R2_SECRET_ACCESS_KEY,
      process.env.R2_ACCOUNT_ID,
    ];
    console.error(redactSecrets(error instanceof Error ? error.message : String(error), secrets));
    process.exit(1);
  });
}
