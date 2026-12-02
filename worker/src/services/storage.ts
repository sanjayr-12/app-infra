import type { AppSummary, BuildManifest, BuildSummary } from "../types/index.js";
import {
  isValidAppSlug,
  isValidBuildId,
  manifestToSummary,
  parseAndValidateManifest,
  parseSummaryFromCustomMetadata,
} from "./manifest.js";

const MANIFEST_KEY_RE = /^apps\/([a-z0-9-]+)\/builds\/([^/]+)\/manifest\.json$/;

interface ListedR2Data {
  objects: R2Object[];
  delimitedPrefixes: string[];
}

async function listAllObjects(
  bucket: R2Bucket,
  options: Omit<R2ListOptions, "cursor">
): Promise<ListedR2Data> {
  const objects: R2Object[] = [];
  const delimitedPrefixes: string[] = [];
  let cursor: string | undefined;

  while (true) {
    const listed = await bucket.list({ ...options, cursor });
    objects.push(...listed.objects);
    if (listed.delimitedPrefixes.length > 0) {
      delimitedPrefixes.push(...listed.delimitedPrefixes);
    }
    if (!listed.truncated || !listed.cursor) {
      break;
    }
    cursor = listed.cursor;
  }

  return { objects, delimitedPrefixes };
}

function compareBuildsNewestFirst(a: BuildSummary, b: BuildSummary): number {
  const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return b.id.localeCompare(a.id, "en", { numeric: true });
}

async function resolveBuildSummariesForApp(
  bucket: R2Bucket,
  appSlug: string
): Promise<BuildSummary[]> {
  if (!isValidAppSlug(appSlug)) {
    return [];
  }

  const prefix = `apps/${appSlug}/builds/`;
  const { objects } = await listAllObjects(bucket, {
    prefix,
    include: ["customMetadata"],
  });

  const existingKeys = new Set(objects.map((obj) => obj.key));
  const candidates: Array<{ obj: R2Object; buildId: string }> = [];

  for (const obj of objects) {
    const match = MANIFEST_KEY_RE.exec(obj.key);
    if (!match) {
      continue;
    }
    const slug = match[1];
    const buildId = match[2];
    if (slug !== appSlug || !buildId || !isValidBuildId(buildId)) {
      continue;
    }
    candidates.push({ obj, buildId });
  }

  const summaries: BuildSummary[] = [];
  const fallbackTargets: Array<{ key: string; buildId: string }> = [];

  for (const { obj, buildId } of candidates) {
    const fromMeta = parseSummaryFromCustomMetadata(obj, appSlug, buildId);
    if (fromMeta) {
      const artifactKey = `apps/${appSlug}/builds/${buildId}/${fromMeta.filename}`;
      if (existingKeys.has(artifactKey)) {
        summaries.push(fromMeta);
      }
      continue;
    }
    fallbackTargets.push({ key: obj.key, buildId });
  }

  // Fallback for manifests uploaded without customMetadata
  if (fallbackTargets.length > 0) {
    const loaded = await Promise.all(
      fallbackTargets.map(async ({ key, buildId }) => {
        const manifestObj = await bucket.get(key);
        if (!manifestObj) {
          return null;
        }
        try {
          const parsed = await manifestObj.json<unknown>();
          const validated = parseAndValidateManifest(parsed, { appSlug, buildId });
          if (!validated) {
            return null;
          }
          const artifactKey = `apps/${appSlug}/builds/${buildId}/${validated.build.filename}`;
          if (!existingKeys.has(artifactKey)) {
            return null;
          }
          return manifestToSummary(validated);
        } catch {
          return null;
        }
      })
    );
    for (const item of loaded) {
      if (item) {
        summaries.push(item);
      }
    }
  }

  summaries.sort(compareBuildsNewestFirst);
  return summaries;
}

export async function listAppsOverview(bucket: R2Bucket): Promise<{
  apps: AppSummary[];
  totalApps: number;
  totalBuilds: number;
  recentBuilds: BuildSummary[];
}> {
  const { delimitedPrefixes } = await listAllObjects(bucket, {
    prefix: "apps/",
    delimiter: "/",
  });

  const appSlugs = delimitedPrefixes
    .map((prefix) => prefix.replace(/^apps\//, "").replace(/\/$/, ""))
    .filter((slug) => isValidAppSlug(slug));

  const perAppBuilds = await Promise.all(
    appSlugs.map((slug) => resolveBuildSummariesForApp(bucket, slug))
  );

  const apps: AppSummary[] = [];
  const allBuilds: BuildSummary[] = [];

  for (const builds of perAppBuilds) {
    const latest = builds[0];
    if (!latest) {
      continue;
    }
    allBuilds.push(...builds);
    apps.push({
      slug: latest.appSlug,
      name: latest.appName,
      totalBuilds: builds.length,
      latestBuild: {
        id: latest.id,
        version: latest.version,
        platform: latest.platform,
        artifactType: latest.artifactType,
        sizeBytes: latest.sizeBytes,
        ...(latest.arch ? { arch: latest.arch } : {}),
        ...(latest.commitMessage ? { commitMessage: latest.commitMessage } : {}),
        createdAt: latest.createdAt,
      },
    });
  }

  apps.sort((a, b) => Date.parse(b.latestBuild.createdAt) - Date.parse(a.latestBuild.createdAt));
  allBuilds.sort(compareBuildsNewestFirst);

  return {
    apps,
    totalApps: apps.length,
    totalBuilds: allBuilds.length,
    recentBuilds: allBuilds.slice(0, 10),
  };
}

export async function listAppBuilds(
  bucket: R2Bucket,
  appSlug: string,
  options: { page: number; limit: number; platform?: string }
): Promise<{
  app: { slug: string; name: string; totalBuilds: number; latestBuild: BuildSummary };
  builds: BuildSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
} | null> {
  const allBuilds = await resolveBuildSummariesForApp(bucket, appSlug);
  const latest = allBuilds[0];
  if (!latest) {
    return null;
  }

  const normalizedPlatform = options.platform?.trim().toLowerCase();
  const filtered = normalizedPlatform
    ? allBuilds.filter((b) => b.platform === normalizedPlatform)
    : allBuilds;

  const limit = Math.min(Math.max(options.limit, 1), 100);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(options.page, 1), totalPages);
  const start = (page - 1) * limit;
  const pageItems = filtered.slice(start, start + limit);

  return {
    app: {
      slug: latest.appSlug,
      name: latest.appName,
      totalBuilds: allBuilds.length,
      latestBuild: latest,
    },
    builds: pageItems,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

export async function getValidatedBuild(
  bucket: R2Bucket,
  appSlug: string,
  buildId: string
): Promise<{ manifest: BuildManifest; objectKey: string } | null> {
  if (!isValidAppSlug(appSlug) || !isValidBuildId(buildId)) {
    return null;
  }

  const manifestKey = `apps/${appSlug}/builds/${buildId}/manifest.json`;
  const manifestObj = await bucket.get(manifestKey);
  if (!manifestObj) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = await manifestObj.json<unknown>();
  } catch {
    return null;
  }

  const manifest = parseAndValidateManifest(parsed, { appSlug, buildId });
  if (!manifest) {
    return null;
  }

  const objectKey = `apps/${appSlug}/builds/${buildId}/${manifest.build.filename}`;
  const head = await bucket.head(objectKey);
  if (!head) {
    return null;
  }

  return { manifest, objectKey };
}
