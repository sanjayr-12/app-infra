import { env, exports } from "cloudflare:workers";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAccessRequest } from "../src/auth/access.js";
import { listAppBuilds } from "../src/services/storage.js";

const TEAM_DOMAIN = "https://example-team.cloudflareaccess.com";
const POLICY_AUD = "test-policy-aud-tag";
const TEST_KID = "test-access-key-1";

let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;
let publicJwk: Record<string, unknown>;
let fetchSpy: ReturnType<typeof vi.spyOn>;

async function signAccessToken(
  overrides: {
    iss?: string;
    aud?: string | string[];
    expOffsetSec?: number;
    email?: string;
    sub?: string;
    key?: CryptoKey;
  } = {}
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const expOffset = overrides.expOffsetSec ?? 3600;
  const builder = new SignJWT({
    ...(overrides.email !== undefined ? { email: overrides.email } : { email: "dev@example.com" }),
  })
    .setProtectedHeader({ alg: "RS256", kid: TEST_KID })
    .setIssuedAt(now - 60)
    .setExpirationTime(now + expOffset)
    .setIssuer(overrides.iss ?? TEAM_DOMAIN)
    .setAudience(overrides.aud ?? POLICY_AUD)
    .setSubject(overrides.sub ?? "user-123");

  return builder.sign(overrides.key ?? privateKey);
}

async function putTestBuild(options: {
  appSlug: string;
  appName: string;
  buildId: string;
  version: string;
  platform?: string;
  artifactType?: string;
  filename?: string;
  contentType?: string;
  payload?: string | Uint8Array;
  createdAt: string;
  includeCustomMetadata?: boolean;
  skipArtifact?: boolean;
  skipManifest?: boolean;
  commitMessage?: string;
  arch?: string;
}) {
  const platform = options.platform ?? "android";
  const artifactType = options.artifactType ?? "apk";
  const filename = options.filename ?? "app-release.apk";
  const contentType = options.contentType ?? "application/vnd.android.package-archive";
  const payloadBytes =
    typeof options.payload === "string"
      ? new TextEncoder().encode(options.payload)
      : (options.payload ?? new TextEncoder().encode(`binary-${options.buildId}`));

  const digest = await crypto.subtle.digest("SHA-256", payloadBytes);
  const sha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const objectKey = `apps/${options.appSlug}/builds/${options.buildId}/${filename}`;
  const manifestKey = `apps/${options.appSlug}/builds/${options.buildId}/manifest.json`;

  if (!options.skipArtifact) {
    await env.BUILDS.put(objectKey, payloadBytes, {
      httpMetadata: { contentType },
    });
  }

  if (!options.skipManifest) {
    const manifest = {
      schemaVersion: 1,
      app: {
        name: options.appName,
        slug: options.appSlug,
      },
      build: {
        id: options.buildId,
        version: options.version,
        platform,
        artifactType,
        filename,
        sizeBytes: payloadBytes.byteLength,
        contentType,
        sha256,
        ...(options.arch ? { arch: options.arch } : {}),
      },
      source: {
        repository: `example/${options.appSlug}`,
        branch: "main",
        commit: "0123456789abcdef0123456789abcdef01234567",
        ...(options.commitMessage ? { commitMessage: options.commitMessage } : {}),
        workflowRunId: options.buildId.split("-")[0] ?? "100",
        workflowRunNumber: 1,
        runAttempt: 1,
      },
      createdAt: options.createdAt,
    };

    const customMetadata =
      options.includeCustomMetadata === false
        ? undefined
        : {
            "schema-version": "1",
            "app-slug": options.appSlug,
            "app-name": encodeURIComponent(options.appName),
            "build-id": options.buildId,
            version: encodeURIComponent(options.version),
            platform,
            "artifact-type": artifactType,
            filename: encodeURIComponent(filename),
            "size-bytes": String(payloadBytes.byteLength),
            "content-type": encodeURIComponent(contentType),
            sha256,
            "created-at": encodeURIComponent(options.createdAt),
            branch: "main",
            commit: "0123456789abcdef0123456789abcdef01234567",
            ...(options.arch ? { arch: encodeURIComponent(options.arch) } : {}),
            ...(options.commitMessage
              ? { "commit-message": encodeURIComponent(options.commitMessage) }
              : {}),
          };

    await env.BUILDS.put(manifestKey, JSON.stringify(manifest), {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
      ...(customMetadata ? { customMetadata } : {}),
    });
  }

  return { sha256, sizeBytes: payloadBytes.byteLength };
}

async function clearBucket() {
  let cursor: string | undefined;
  while (true) {
    const listed = await env.BUILDS.list({ cursor });
    if (listed.objects.length > 0) {
      await env.BUILDS.delete(listed.objects.map((o) => o.key));
    }
    if (!listed.truncated || !listed.cursor) {
      break;
    }
    cursor = listed.cursor;
  }
}

beforeAll(async () => {
  const pair = await generateKeyPair("RS256", { extractable: true });
  privateKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: TEST_KID, alg: "RS256", use: "sig" };

  const otherPair = await generateKeyPair("RS256", { extractable: true });
  otherPrivateKey = otherPair.privateKey;

  const originalFetch = globalThis.fetch.bind(globalThis);
  fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url === `${TEAM_DOMAIN}/cdn-cgi/access/certs`) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return originalFetch(input, init);
  });
});

afterAll(() => {
  fetchSpy?.mockRestore();
});

beforeEach(async () => {
  await clearBucket();
});

describe("Cloudflare Access authentication and asset protection", () => {
  it("rejects unauthenticated requests to API and dashboard routes", async () => {
    const apiRes = await exports.default.fetch("https://app.example.com/api/health");
    expect(apiRes.status).toBe(401);
    expect(await apiRes.json()).toMatchObject({ code: "missing_token" });

    const assetRes = await exports.default.fetch("https://app.example.com/");
    expect(assetRes.status).toBe(401);
  });

  it("rejects malformed, wrong-key, wrong-audience, wrong-issuer, and expired JWTs", async () => {
    const cases = [
      "not-a-jwt",
      await signAccessToken({ key: otherPrivateKey }),
      await signAccessToken({ aud: "wrong-aud" }),
      await signAccessToken({ iss: "https://attacker.cloudflareaccess.com" }),
      await signAccessToken({ expOffsetSec: -120 }),
    ];

    for (const badToken of cases) {
      const res = await exports.default.fetch("https://app.example.com/api/apps", {
        headers: { "Cf-Access-Jwt-Assertion": badToken },
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ code: "invalid_token" });
    }
  });

  it("fails closed if Access config env variables are missing", async () => {
    const token = await signAccessToken();
    const misconfigured = await verifyAccessRequest(
      new Request("https://app.example.com/api/health", {
        headers: { "Cf-Access-Jwt-Assertion": token },
      }),
      { ACCESS_TEAM_DOMAIN: "", ACCESS_POLICY_AUD: POLICY_AUD }
    );
    expect(misconfigured.ok).toBe(false);
    if (!misconfigured.ok) {
      expect(misconfigured.status).toBe(503);
    }
  });

  it("serves static dashboard assets only when authenticated", async () => {
    const token = await signAccessToken();
    const res = await exports.default.fetch("https://app.example.com/", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });
});

describe("Worker API endpoints and R2 storage", () => {
  it("returns minimal health response without leaking account or bucket internals", async () => {
    const token = await signAccessToken();
    const res = await exports.default.fetch("https://app.example.com/api/health", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.service).toBe("app-infra");
    expect(JSON.stringify(body)).not.toContain("app-builds");
    expect(JSON.stringify(body)).not.toContain(POLICY_AUD);
  });

  it("handles empty bucket cleanly", async () => {
    const token = await signAccessToken();
    const res = await exports.default.fetch("https://app.example.com/api/apps", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      apps: [],
      totalApps: 0,
      totalBuilds: 0,
      recentBuilds: [],
    });
  });

  it("lists applications, ignores orphaned artifacts and invalid manifests, and sorts newest first", async () => {
    await putTestBuild({
      appSlug: "alpha-app",
      appName: "Alpha App",
      buildId: "999-1",
      version: "1.0.0",
      createdAt: "2026-12-01T10:00:00.000Z",
    });
    await putTestBuild({
      appSlug: "alpha-app",
      appName: "Alpha App",
      buildId: "1000-1",
      version: "1.0.1",
      createdAt: "2026-12-02T10:00:00.000Z",
      commitMessage: "Fix navigation bar",
      includeCustomMetadata: false,
    });

    await putTestBuild({
      appSlug: "alpha-app",
      appName: "Alpha App",
      buildId: "1001-1",
      version: "1.0.2",
      createdAt: "2026-12-02T11:00:00.000Z",
      skipManifest: true,
    });

    await putTestBuild({
      appSlug: "ghost-app",
      appName: "Ghost App",
      buildId: "100-1",
      version: "0.1.0",
      createdAt: "2026-12-02T12:00:00.000Z",
      skipArtifact: true,
    });

    await env.BUILDS.put("apps/broken-app/builds/1-1/app.apk", "bytes");
    await env.BUILDS.put("apps/broken-app/builds/1-1/manifest.json", "{invalid-json");

    await putTestBuild({
      appSlug: "beta-app",
      appName: "Beta App",
      buildId: "50-1",
      version: "2.0.0",
      platform: "linux",
      artifactType: "binary",
      filename: "beta-linux-amd64",
      contentType: "application/octet-stream",
      createdAt: "2026-12-02T12:30:00.000Z",
    });

    const token = await signAccessToken();
    const res = await exports.default.fetch("https://app.example.com/api/apps", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      apps: Array<{ slug: string; totalBuilds: number; latestBuild: { id: string } }>;
      totalApps: number;
      totalBuilds: number;
    };

    expect(data.totalApps).toBe(2);
    expect(data.totalBuilds).toBe(3);
    expect(data.apps.map((a) => a.slug)).toEqual(["beta-app", "alpha-app"]);
    expect(data.apps[1]?.totalBuilds).toBe(2);
    expect(data.apps[1]?.latestBuild.id).toBe("1000-1");
  });

  it("paginates build listing newest-first and handles missing apps/builds", async () => {
    await putTestBuild({
      appSlug: "my-app",
      appName: "My App",
      buildId: "1-1",
      version: "1.0.0",
      createdAt: "2026-12-01T01:00:00.000Z",
    });
    await putTestBuild({
      appSlug: "my-app",
      appName: "My App",
      buildId: "2-1",
      version: "1.0.1",
      createdAt: "2026-12-01T02:00:00.000Z",
    });
    await putTestBuild({
      appSlug: "my-app",
      appName: "My App",
      buildId: "3-1",
      version: "1.0.2",
      createdAt: "2026-12-01T03:00:00.000Z",
    });

    const token = await signAccessToken();

    const page1Res = await exports.default.fetch(
      "https://app.example.com/api/apps/my-app/builds?page=1&limit=2",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as {
      builds: Array<{ id: string }>;
      pagination: { page: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean };
    };
    expect(page1.builds.map((b) => b.id)).toEqual(["3-1", "2-1"]);
    expect(page1.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNext: true,
      hasPrev: false,
    });

    const page2Res = await exports.default.fetch(
      "https://app.example.com/api/apps/my-app/builds?page=2&limit=2",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    const page2 = (await page2Res.json()) as { builds: Array<{ id: string }> };
    expect(page2.builds.map((b) => b.id)).toEqual(["1-1"]);

    const missingAppRes = await exports.default.fetch(
      "https://app.example.com/api/apps/unknown-app/builds",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(missingAppRes.status).toBe(404);

    const missingBuildRes = await exports.default.fetch(
      "https://app.example.com/api/apps/my-app/builds/999-1",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(missingBuildRes.status).toBe(404);

    const badSlugRes = await exports.default.fetch(
      "https://app.example.com/api/apps/BAD_SLUG/builds",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(badSlugRes.status).toBe(400);
  });

  it("handles multi-cursor truncated R2 list responses", async () => {
    const manifestObj = {
      key: "apps/paged-app/builds/10-1/manifest.json",
      customMetadata: {
        "schema-version": "1",
        "app-slug": "paged-app",
        "app-name": "Paged%20App",
        "build-id": "10-1",
        version: "1.0.0",
        platform: "android",
        "artifact-type": "apk",
        filename: "app.apk",
        "size-bytes": "12",
        "content-type": "application/vnd.android.package-archive",
        sha256: "abc",
        "created-at": "2026-12-02T10:00:00.000Z",
      },
    } as unknown as R2Object;

    const artifactObj = {
      key: "apps/paged-app/builds/10-1/app.apk",
    } as unknown as R2Object;

    let callCount = 0;
    const mockBucket = {
      async list(opts?: R2ListOptions) {
        callCount += 1;
        if (!opts?.cursor) {
          return {
            objects: [manifestObj],
            delimitedPrefixes: [],
            truncated: true,
            cursor: "page-2-cursor",
          };
        }
        return {
          objects: [artifactObj],
          delimitedPrefixes: [],
          truncated: false,
        };
      },
    } as unknown as R2Bucket;

    const res = await listAppBuilds(mockBucket, "paged-app", { page: 1, limit: 10 });
    expect(callCount).toBe(2);
    expect(res?.builds).toHaveLength(1);
    expect(res?.builds[0]?.id).toBe("10-1");
  });

  it("returns validated manifest and streams full and Range download with safe headers", async () => {
    const payload = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const { sha256, sizeBytes } = await putTestBuild({
      appSlug: "dl-app",
      appName: "Download App",
      buildId: "77-1",
      version: "3.1.4",
      filename: "my-release.apk",
      payload,
      createdAt: "2026-12-02T09:00:00.000Z",
    });

    const token = await signAccessToken();

    const detailRes = await exports.default.fetch(
      "https://app.example.com/api/apps/dl-app/builds/77-1",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(detailRes.status).toBe(200);
    const manifest = (await detailRes.json()) as { build: { sha256: string; sizeBytes: number } };
    expect(manifest.build.sha256).toBe(sha256);
    expect(manifest.build.sizeBytes).toBe(sizeBytes);

    const fullRes = await exports.default.fetch(
      "https://app.example.com/api/apps/dl-app/builds/77-1/download",
      { headers: { "Cf-Access-Jwt-Assertion": token } }
    );
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get("Content-Type")).toBe("application/vnd.android.package-archive");
    expect(fullRes.headers.get("Content-Disposition")).toContain('filename="my-release.apk"');
    expect(fullRes.headers.get("Content-Length")).toBe(String(sizeBytes));
    expect(fullRes.headers.get("Accept-Ranges")).toBe("bytes");
    expect(fullRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(fullRes.headers.get("Cache-Control")).toBe("private, no-store");
    expect(new TextDecoder().decode(await fullRes.arrayBuffer())).toBe(payload);

    const rangeRes = await exports.default.fetch(
      "https://app.example.com/api/apps/dl-app/builds/77-1/download",
      {
        headers: {
          "Cf-Access-Jwt-Assertion": token,
          Range: "bytes=0-9",
        },
      }
    );
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("Content-Range")).toBe(`bytes 0-9/${sizeBytes}`);
    expect(rangeRes.headers.get("Content-Length")).toBe("10");
    expect(new TextDecoder().decode(await rangeRes.arrayBuffer())).toBe("0123456789");
  });
});
