import type {
  AppBuildsResponse,
  AppsOverviewResponse,
  BuildManifest,
} from "@/types";

export class ApiError extends Error {
  status: number;
  isAuthExpired: boolean;

  constructor(message: string, status: number, isAuthExpired = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isAuthExpired = isAuthExpired;
  }
}

async function apiFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: "GET",
    credentials: "same-origin",
    headers: {
      // Instructs Cloudflare Access to return 401 rather than a cross-origin 302 redirect on expired sessions.
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json",
    },
    signal,
  });

  if (response.status === 401 || response.status === 403 || response.type === "opaqueredirect") {
    throw new ApiError(
      "Your authentication session has expired or requires sign-in.",
      response.status || 401,
      true
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (typeof data.error === "string" && data.error.trim()) {
        message = data.error;
      }
    } catch {
    }
    throw new ApiError(message, response.status, false);
  }

  return (await response.json()) as T;
}

export function fetchAppsOverview(signal?: AbortSignal): Promise<AppsOverviewResponse> {
  return apiFetch<AppsOverviewResponse>("/api/apps", signal);
}

export function fetchAppBuilds(
  appSlug: string,
  options: { page?: number; limit?: number; platform?: string } = {},
  signal?: AbortSignal
): Promise<AppBuildsResponse> {
  const params = new URLSearchParams();
  if (options.page) {
    params.set("page", String(options.page));
  }
  if (options.limit) {
    params.set("limit", String(options.limit));
  }
  if (options.platform && options.platform !== "all") {
    params.set("platform", options.platform);
  }
  const query = params.toString();
  const encodedSlug = encodeURIComponent(appSlug);
  return apiFetch<AppBuildsResponse>(
    `/api/apps/${encodedSlug}/builds${query ? `?${query}` : ""}`,
    signal
  );
}

export function fetchBuildManifest(
  appSlug: string,
  buildId: string,
  signal?: AbortSignal
): Promise<BuildManifest> {
  return apiFetch<BuildManifest>(
    `/api/apps/${encodeURIComponent(appSlug)}/builds/${encodeURIComponent(buildId)}`,
    signal
  );
}

export function getBuildDownloadUrl(appSlug: string, buildId: string): string {
  return `/api/apps/${encodeURIComponent(appSlug)}/builds/${encodeURIComponent(buildId)}/download`;
}
