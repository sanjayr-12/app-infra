import { Hono } from "hono";
import { verifyAccessRequest, type AccessVerifyOptions } from "./auth/access.js";
import { createAppsRoutes, type AppHonoVariables } from "./routes/apps.js";
import { createBuildsRoutes } from "./routes/builds.js";

export function createApp(authOptions: AccessVerifyOptions = {}) {
  const app = new Hono<{ Bindings: Env; Variables: AppHonoVariables }>();

  // Enforce Cloudflare Access JWT verification fail-closed on every API and asset route.
  app.use("*", async (c, next) => {
    const auth = await verifyAccessRequest(c.req.raw, c.env, authOptions);
    if (!auth.ok) {
      const pathname = new URL(c.req.url).pathname;
      if (pathname.startsWith("/api/")) {
        return c.json({ error: auth.message, code: auth.code }, auth.status, {
          "Cache-Control": "no-store",
        });
      }
      return c.text(auth.message, auth.status, {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
    }

    c.set("accessIdentity", auth.identity);
    await next();
  });

  app.get("/api/health", (c) => {
    return c.json(
      {
        status: "ok",
        service: "app-infra",
        timestamp: new Date().toISOString(),
      },
      200,
      { "Cache-Control": "no-store" }
    );
  });

  app.route("/api/apps", createAppsRoutes());
  app.route("/api/apps", createBuildsRoutes());

  app.all("/api/*", (c) => {
    return c.json({ error: "Not found" }, 404);
  });

  // Protected static asset routing: only reached after Access JWT verification succeeds.
  app.get("*", async (c) => {
    if (!c.env.ASSETS) {
      return c.text("Static assets binding unavailable", 500);
    }
    const assetResponse = await c.env.ASSETS.fetch(c.req.raw);
    const headers = new Headers(assetResponse.headers);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "no-referrer");
    if (headers.get("Content-Type")?.includes("text/html")) {
      headers.set("Cache-Control", "private, no-store");
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  });

  app.onError((error, c) => {
    const pathname = new URL(c.req.url).pathname;
    console.error(
      JSON.stringify({
        message: "unhandled worker error",
        path: pathname,
        error: error instanceof Error ? error.message : "unknown",
      })
    );
    if (pathname.startsWith("/api/")) {
      return c.json({ error: "Internal server error" }, 500);
    }
    return c.text("Internal server error", 500);
  });

  return app;
}

const app = createApp();

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> | Response {
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
