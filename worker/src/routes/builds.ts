import { Hono } from "hono";
import { isValidAppSlug, isValidBuildId } from "../services/manifest.js";
import { getValidatedBuild } from "../services/storage.js";
import type { AppHonoVariables } from "./apps.js";

function sanitizeContentDispositionFilename(filename: string): string {
  const clean = filename.replace(/["\\/\r\n]/g, "_");
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${clean}"; filename*=UTF-8''${encoded}`;
}

export function createBuildsRoutes() {
  const routes = new Hono<{ Bindings: Env; Variables: AppHonoVariables }>();

  routes.get("/:appSlug/builds/:buildId", async (c) => {
    const appSlug = c.req.param("appSlug");
    const buildId = c.req.param("buildId");

    if (!isValidAppSlug(appSlug) || !isValidBuildId(buildId)) {
      return c.json({ error: "Invalid application or build identifier" }, 400);
    }

    const validated = await getValidatedBuild(c.env.BUILDS, appSlug, buildId);
    if (!validated) {
      return c.json({ error: "Build not found" }, 404);
    }

    return c.json(validated.manifest, 200, {
      "Cache-Control": "private, no-store",
    });
  });

  routes.get("/:appSlug/builds/:buildId/download", async (c) => {
    const appSlug = c.req.param("appSlug");
    const buildId = c.req.param("buildId");

    if (!isValidAppSlug(appSlug) || !isValidBuildId(buildId)) {
      return c.json({ error: "Invalid application or build identifier" }, 400);
    }

    const validated = await getValidatedBuild(c.env.BUILDS, appSlug, buildId);
    if (!validated) {
      return c.json({ error: "Build not found" }, 404);
    }

    const rangeHeader = c.req.header("range");
    const object = await c.env.BUILDS.get(
      validated.objectKey,
      rangeHeader ? { range: c.req.raw.headers } : undefined
    );

    if (!object) {
      return c.json({ error: "Artifact object not found" }, 404);
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", validated.manifest.build.contentType || "application/octet-stream");
    headers.set(
      "Content-Disposition",
      sanitizeContentDispositionFilename(validated.manifest.build.filename)
    );
    headers.set("Accept-Ranges", "bytes");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "private, no-store");
    if (object.httpEtag) {
      headers.set("ETag", object.httpEtag);
    }

    let status = 200;
    if (rangeHeader && object.range && "offset" in object.range && "length" in object.range) {
      const start = object.range.offset ?? 0;
      const length = object.range.length ?? object.size;
      if (length > 0 && object.size > 0) {
        const end = start + length - 1;
        headers.set("Content-Range", `bytes ${start}-${end}/${object.size}`);
        headers.set("Content-Length", String(length));
        status = 206;
      }
    } else if (Number.isFinite(object.size) && object.size >= 0) {
      headers.set("Content-Length", String(object.size));
    }

    const body = "body" in object ? object.body : null;
    if (!body) {
      return c.json({ error: "Artifact stream unavailable" }, 416);
    }

    return new Response(body, { status, headers });
  });

  return routes;
}
