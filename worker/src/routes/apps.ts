import { Hono } from "hono";
import { isValidAppSlug } from "../services/manifest.js";
import { listAppBuilds, listAppsOverview } from "../services/storage.js";
import type { AccessIdentity } from "../types/index.js";

export type AppHonoVariables = {
  accessIdentity: AccessIdentity;
};

export function createAppsRoutes() {
  const routes = new Hono<{ Bindings: Env; Variables: AppHonoVariables }>();

  routes.get("/", async (c) => {
    const overview = await listAppsOverview(c.env.BUILDS);
    return c.json(overview, 200, {
      "Cache-Control": "private, no-store",
    });
  });

  routes.get("/:appSlug/builds", async (c) => {
    const appSlug = c.req.param("appSlug");
    if (!isValidAppSlug(appSlug)) {
      return c.json({ error: "Invalid application identifier" }, 400);
    }

    const pageParam = c.req.query("page");
    const limitParam = c.req.query("limit");
    const platformParam = c.req.query("platform");

    const page = pageParam ? Number.parseInt(pageParam, 10) : 1;
    const limit = limitParam ? Number.parseInt(limitParam, 10) : 20;

    if (!Number.isFinite(page) || page < 1 || !Number.isFinite(limit) || limit < 1) {
      return c.json({ error: "Invalid pagination parameters" }, 400);
    }

    const result = await listAppBuilds(c.env.BUILDS, appSlug, {
      page,
      limit,
      platform: platformParam,
    });

    if (!result) {
      return c.json({ error: "Application not found" }, 404);
    }

    return c.json(result, 200, {
      "Cache-Control": "private, no-store",
    });
  });

  return routes;
}
