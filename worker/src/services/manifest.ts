import type { BuildManifest, BuildSummary } from "../types/index.js";

const APP_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const BUILD_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SAFE_FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
const MIME_TYPE_RE = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i;
const TOKEN_RE = /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]?$/;

export function isValidAppSlug(value: string): boolean {
  return APP_SLUG_RE.test(value);
}

export function isValidBuildId(value: string): boolean {
  return BUILD_ID_RE.test(value) && !value.includes("..");
}

export function isSafeFilename(value: string): boolean {
  return SAFE_FILENAME_RE.test(value) && !value.includes("..") && value !== "manifest.json";
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (!isNonEmptyString(value)) {
    return false;
  }
  return Number.isFinite(Date.parse(value));
}

function decodeMetaValue(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

interface CoreBuildFields {
  appName: string;
  appSlug: string;
  buildId: string;
  version: string;
  platform: string;
  artifactType: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
  sha256: string;
  createdAt: string;
}

function validateCoreBuildFields(
  input: {
    appName: unknown;
    appSlug: unknown;
    buildId: unknown;
    version: unknown;
    platform: unknown;
    artifactType: unknown;
    filename: unknown;
    sizeBytes: unknown;
    contentType: unknown;
    sha256: unknown;
    createdAt: unknown;
  },
  expected?: { appSlug?: string; buildId?: string }
): CoreBuildFields | null {
  if (
    !isNonEmptyString(input.appName) ||
    !isNonEmptyString(input.appSlug) ||
    !isValidAppSlug(input.appSlug) ||
    (expected?.appSlug && input.appSlug !== expected.appSlug)
  ) {
    return null;
  }

  if (
    !isNonEmptyString(input.buildId) ||
    !isValidBuildId(input.buildId) ||
    (expected?.buildId && input.buildId !== expected.buildId)
  ) {
    return null;
  }

  if (
    !isNonEmptyString(input.version) ||
    !isNonEmptyString(input.platform) ||
    !TOKEN_RE.test(input.platform) ||
    !isNonEmptyString(input.artifactType) ||
    !TOKEN_RE.test(input.artifactType) ||
    !isNonEmptyString(input.filename) ||
    !isSafeFilename(input.filename) ||
    typeof input.sizeBytes !== "number" ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    !isNonEmptyString(input.contentType) ||
    !MIME_TYPE_RE.test(input.contentType) ||
    !isNonEmptyString(input.sha256) ||
    !isValidIsoTimestamp(input.createdAt)
  ) {
    return null;
  }

  return {
    appName: input.appName.trim(),
    appSlug: input.appSlug,
    buildId: input.buildId,
    version: input.version.trim(),
    platform: input.platform,
    artifactType: input.artifactType,
    filename: input.filename,
    sizeBytes: input.sizeBytes,
    contentType: input.contentType,
    sha256: input.sha256.trim(),
    createdAt: input.createdAt,
  };
}

/**
 * Validates and normalizes a raw JSON manifest object (schemaVersion 1).
 */
export function parseAndValidateManifest(
  raw: unknown,
  expected?: { appSlug?: string; buildId?: string }
): BuildManifest | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return null;
  }

  const app = obj.app as Record<string, unknown> | undefined;
  const build = obj.build as Record<string, unknown> | undefined;
  const source = obj.source as Record<string, unknown> | undefined;
  if (!app || typeof app !== "object" || !build || typeof build !== "object" || !source || typeof source !== "object") {
    return null;
  }

  const core = validateCoreBuildFields(
    {
      appName: app.name,
      appSlug: app.slug,
      buildId: build.id,
      version: build.version,
      platform: build.platform,
      artifactType: build.artifactType,
      filename: build.filename,
      sizeBytes: build.sizeBytes,
      contentType: build.contentType,
      sha256: build.sha256,
      createdAt: obj.createdAt,
    },
    expected
  );
  if (!core) {
    return null;
  }

  if (
    !isNonEmptyString(source.repository) ||
    !isNonEmptyString(source.branch) ||
    !isNonEmptyString(source.commit) ||
    !isNonEmptyString(source.workflowRunId) ||
    typeof source.workflowRunNumber !== "number" ||
    !Number.isFinite(source.workflowRunNumber) ||
    typeof source.runAttempt !== "number" ||
    !Number.isFinite(source.runAttempt)
  ) {
    return null;
  }

  return {
    schemaVersion: 1,
    app: {
      name: core.appName,
      slug: core.appSlug,
    },
    build: {
      id: core.buildId,
      version: core.version,
      platform: core.platform,
      artifactType: core.artifactType,
      filename: core.filename,
      sizeBytes: core.sizeBytes,
      contentType: core.contentType,
      sha256: core.sha256,
      ...(isNonEmptyString(build.arch) ? { arch: build.arch.trim() } : {}),
    },
    source: {
      repository: source.repository.trim(),
      branch: source.branch.trim(),
      commit: source.commit.trim(),
      ...(isNonEmptyString(source.commitMessage) ? { commitMessage: source.commitMessage.trim() } : {}),
      workflowRunId: source.workflowRunId.trim(),
      workflowRunNumber: source.workflowRunNumber,
      runAttempt: source.runAttempt,
    },
    ...(isNonEmptyString(obj.notes) ? { notes: obj.notes.trim() } : {}),
    createdAt: core.createdAt,
  };
}

export function manifestToSummary(manifest: BuildManifest): BuildSummary {
  return {
    id: manifest.build.id,
    appSlug: manifest.app.slug,
    appName: manifest.app.name,
    version: manifest.build.version,
    platform: manifest.build.platform,
    artifactType: manifest.build.artifactType,
    filename: manifest.build.filename,
    sizeBytes: manifest.build.sizeBytes,
    contentType: manifest.build.contentType,
    sha256: manifest.build.sha256,
    ...(manifest.build.arch ? { arch: manifest.build.arch } : {}),
    branch: manifest.source.branch,
    commit: manifest.source.commit,
    ...(manifest.source.commitMessage ? { commitMessage: manifest.source.commitMessage } : {}),
    createdAt: manifest.createdAt,
  };
}

/**
 * Extracts a validated BuildSummary from R2 customMetadata attached to manifest.json
 * to avoid N+1 object GET calls during listing and sorting.
 */
export function parseSummaryFromCustomMetadata(
  obj: R2Object,
  expectedAppSlug: string,
  expectedBuildId: string
): BuildSummary | null {
  const meta = obj.customMetadata;
  if (!meta || meta["schema-version"] !== "1") {
    return null;
  }

  const core = validateCoreBuildFields(
    {
      appName: decodeMetaValue(meta["app-name"]),
      appSlug: meta["app-slug"],
      buildId: meta["build-id"],
      version: decodeMetaValue(meta.version),
      platform: meta.platform,
      artifactType: meta["artifact-type"],
      filename: decodeMetaValue(meta.filename),
      sizeBytes: Number(meta["size-bytes"]),
      contentType: decodeMetaValue(meta["content-type"]),
      sha256: meta.sha256,
      createdAt: decodeMetaValue(meta["created-at"]),
    },
    { appSlug: expectedAppSlug, buildId: expectedBuildId }
  );
  if (!core) {
    return null;
  }

  const arch = decodeMetaValue(meta.arch);
  const branch = decodeMetaValue(meta.branch);
  const commit = decodeMetaValue(meta.commit);
  const commitMessage = decodeMetaValue(meta["commit-message"]);

  return {
    id: core.buildId,
    appSlug: core.appSlug,
    appName: core.appName,
    version: core.version,
    platform: core.platform,
    artifactType: core.artifactType,
    filename: core.filename,
    sizeBytes: core.sizeBytes,
    contentType: core.contentType,
    sha256: core.sha256,
    ...(isNonEmptyString(arch) ? { arch } : {}),
    ...(isNonEmptyString(branch) ? { branch } : {}),
    ...(isNonEmptyString(commit) ? { commit } : {}),
    ...(isNonEmptyString(commitMessage) ? { commitMessage } : {}),
    createdAt: core.createdAt,
  };
}
