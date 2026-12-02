import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AccessIdentity } from "../types/index.js";

export type AccessAuthResult =
  | { ok: true; identity: AccessIdentity }
  | { ok: false; status: 401 | 403 | 503; code: string; message: string };

export interface AccessVerifyOptions {
  jwks?: ReturnType<typeof createRemoteJWKSet>;
}

/**
 * Verifies the Cloudflare Access Cf-Access-Jwt-Assertion header using JWKS signature,
 * issuer, audience, and expiration checks. Fails closed if config or token validation fails.
 */
export async function verifyAccessRequest(
  request: Request,
  env: Pick<Env, "ACCESS_TEAM_DOMAIN" | "ACCESS_POLICY_AUD">,
  options: AccessVerifyOptions = {}
): Promise<AccessAuthResult> {
  const rawTeamDomain = (env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/\/+$/, "");
  const policyAud = (env.ACCESS_POLICY_AUD ?? "").trim();

  if (!rawTeamDomain || !rawTeamDomain.startsWith("https://") || !policyAud) {
    return {
      ok: false,
      status: 503,
      code: "auth_not_configured",
      message: "Authentication configuration is unavailable",
    };
  }

  const token = request.headers.get("cf-access-jwt-assertion")?.trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: "missing_token",
      message: "Authentication required",
    };
  }

  try {
    const jwks =
      options.jwks ??
      createRemoteJWKSet(new URL(`${rawTeamDomain}/cdn-cgi/access/certs`));

    const { payload } = await jwtVerify(token, jwks, {
      issuer: rawTeamDomain,
      audience: policyAud,
    });

    const email = typeof payload.email === "string" ? payload.email : undefined;
    const sub = typeof payload.sub === "string" ? payload.sub : undefined;

    if (!email && !sub) {
      return {
        ok: false,
        status: 403,
        code: "invalid_claims",
        message: "Access token missing subject identity",
      };
    }

    return {
      ok: true,
      identity: { email, sub },
    };
  } catch {
    return {
      ok: false,
      status: 403,
      code: "invalid_token",
      message: "Invalid or expired authentication token",
    };
  }
}
