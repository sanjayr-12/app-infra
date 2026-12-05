"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Clock,
  Download,
  Layers,
  Package,
  Search,
  Smartphone,
} from "lucide-react";
import { DashboardHeader } from "@/components/dashboard-shell";
import { ErrorBanner } from "@/components/error-banner";
import { PlatformBadge } from "@/components/platform-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, fetchAppsOverview, getBuildDownloadUrl } from "@/lib/api";
import { formatBytes, formatRelativeTime, shortSha } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppsOverviewResponse } from "@/types";

function matchesFilter(
  item: { name: string; slug: string; platform: string; version: string; commitMessage?: string },
  platformFilter: string,
  query: string
): boolean {
  if (platformFilter !== "all" && item.platform !== platformFilter) {
    return false;
  }
  if (!query) {
    return true;
  }
  return (
    item.name.toLowerCase().includes(query) ||
    item.slug.toLowerCase().includes(query) ||
    item.version.toLowerCase().includes(query) ||
    (item.commitMessage ?? "").toLowerCase().includes(query)
  );
}

export function HomeDashboard() {
  const [data, setData] = useState<AppsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ message: string; isAuthExpired: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const overview = await fetchAppsOverview();
      setData(overview);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isAuthExpired: err.isAuthExpired });
      } else {
        setError({
          message: err instanceof Error ? err.message : "Failed to load applications",
          isAuthExpired: false,
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const platforms = useMemo(() => {
    const set = new Set<string>();
    for (const app of data?.apps ?? []) {
      set.add(app.latestBuild.platform);
    }
    for (const build of data?.recentBuilds ?? []) {
      set.add(build.platform);
    }
    return ["all", ...Array.from(set).sort()];
  }, [data]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.apps ?? []).filter((app) =>
      matchesFilter(
        {
          name: app.name,
          slug: app.slug,
          platform: app.latestBuild.platform,
          version: app.latestBuild.version,
          commitMessage: app.latestBuild.commitMessage,
        },
        platformFilter,
        q
      )
    );
  }, [data, platformFilter, query]);

  const filteredRecent = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.recentBuilds ?? []).filter((build) =>
      matchesFilter(
        {
          name: build.appName,
          slug: build.appSlug,
          platform: build.platform,
          version: build.version,
          commitMessage: build.commitMessage,
        },
        platformFilter,
        q
      )
    );
  }, [data, platformFilter, query]);

  const latestTimestamp = data?.recentBuilds[0]?.createdAt;

  return (
    <div className="min-h-screen w-full min-w-0 bg-background">
      <DashboardHeader onRefresh={() => void loadData(true)} isRefreshing={refreshing} />

      <main className="mx-auto w-full max-w-5xl space-y-6 px-3.5 py-5 pb-14 sm:px-4">
        {error ? (
          <ErrorBanner
            message={error.message}
            isAuthExpired={error.isAuthExpired}
            onRetry={() => void loadData(false)}
          />
        ) : null}

        <section className="grid grid-cols-3 gap-2 sm:gap-4" aria-label="Platform summary">
          <Card>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between gap-1 text-muted-foreground">
                <span className="truncate text-[11px] sm:text-xs font-medium">Apps</span>
                <Smartphone className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              </div>
              <div className="mt-1.5 truncate text-lg sm:text-2xl font-bold tabular-nums">
                {loading ? <Skeleton className="h-7 w-10" /> : data?.totalApps ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between gap-1 text-muted-foreground">
                <span className="truncate text-[11px] sm:text-xs font-medium">Builds</span>
                <Layers className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              </div>
              <div className="mt-1.5 truncate text-lg sm:text-2xl font-bold tabular-nums">
                {loading ? <Skeleton className="h-7 w-12" /> : data?.totalBuilds ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between gap-1 text-muted-foreground">
                <span className="truncate text-[11px] sm:text-xs font-medium">Latest</span>
                <Clock className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              </div>
              <div className="mt-1.5 truncate text-xs sm:text-lg font-semibold leading-tight">
                {loading ? (
                  <Skeleton className="h-7 w-16 max-w-full" />
                ) : latestTimestamp ? (
                  formatRelativeTime(latestTimestamp)
                ) : (
                  "—"
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="min-w-0 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search applications, versions, or commits..."
              aria-label="Search applications"
              className="pl-9"
            />
          </div>

          {platforms.length > 1 ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by platform">
              {platforms.map((platform) => {
                const active = platformFilter === platform;
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => setPlatformFilter(platform)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium uppercase tracking-wide transition-colors cursor-pointer",
                      active
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>

        {loading ? (
          <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((item) => (
              <Card key={item}>
                <CardHeader>
                  <Skeleton className="h-5 w-40 max-w-full" />
                  <Skeleton className="h-4 w-24 max-w-full" />
                </CardHeader>
                <CardContent className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))}
          </section>
        ) : null}

        {!loading && !error && (data?.apps.length ?? 0) === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <Package className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold">No builds published yet</h2>
              <p className="mt-1.5 max-w-md text-xs sm:text-sm text-muted-foreground">
                Push a release build from GitHub Actions using the{" "}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                  r2-publish
                </code>{" "}
                action and your applications will appear here automatically.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {!loading && filteredApps.length > 0 ? (
          <section className="min-w-0 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Applications ({filteredApps.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredApps.map((app) => (
                <Card key={app.slug} className="flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <CardTitle className="truncate text-base sm:text-lg">{app.name}</CardTitle>
                        <CardDescription className="truncate font-mono text-xs">
                          {app.slug}
                        </CardDescription>
                      </div>
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {app.totalBuilds} {app.totalBuilds === 1 ? "build" : "builds"}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="min-w-0 space-y-2 rounded-lg border border-border/70 bg-background/50 p-3">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <PlatformBadge
                          platform={app.latestBuild.platform}
                          artifactType={app.latestBuild.artifactType}
                          arch={app.latestBuild.arch}
                        />
                        <span className="max-w-full truncate font-mono text-xs font-semibold text-foreground">
                          v{app.latestBuild.version}
                        </span>
                      </div>

                      {app.latestBuild.commitMessage ? (
                        <p className="line-clamp-2 break-words text-xs leading-relaxed text-muted-foreground">
                          {app.latestBuild.commitMessage}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{formatBytes(app.latestBuild.sizeBytes)}</span>
                        <span>{formatRelativeTime(app.latestBuild.createdAt)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
                      <a
                        href={getBuildDownloadUrl(app.slug, app.latestBuild.id)}
                        className={cn(
                          buttonVariants({ variant: "default", size: "default" }),
                          "w-full min-w-0"
                        )}
                      >
                        <Download className="h-4 w-4" />
                        Download
                      </a>
                      <Link
                        href={`/app?slug=${encodeURIComponent(app.slug)}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "default" }),
                          "w-full min-w-0"
                        )}
                      >
                        History
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        ) : null}

        {!loading && (data?.apps.length ?? 0) > 0 && filteredApps.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No applications match your current search or platform filter.
            </CardContent>
          </Card>
        ) : null}

        {!loading && filteredRecent.length > 0 ? (
          <section className="min-w-0 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Builds
            </h2>
            <Card>
              <div className="divide-y divide-border/80">
                {filteredRecent.map((build) => (
                  <div
                    key={`${build.appSlug}-${build.id}`}
                    className="flex min-w-0 flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          href={`/app?slug=${encodeURIComponent(build.appSlug)}&build=${encodeURIComponent(build.id)}`}
                          className="max-w-full truncate font-semibold hover:text-primary transition-colors"
                        >
                          {build.appName}
                        </Link>
                        <span className="max-w-full truncate font-mono text-xs text-muted-foreground">
                          v{build.version}
                        </span>
                        <PlatformBadge
                          platform={build.platform}
                          artifactType={build.artifactType}
                        />
                      </div>

                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{formatBytes(build.sizeBytes)}</span>
                        <span>{formatRelativeTime(build.createdAt)}</span>
                        {build.commit ? (
                          <span className="font-mono">{shortSha(build.commit)}</span>
                        ) : null}
                      </div>

                      {build.commitMessage ? (
                        <p className="line-clamp-2 break-words text-xs text-muted-foreground sm:line-clamp-1">
                          {build.commitMessage}
                        </p>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                      <Link
                        href={`/app?slug=${encodeURIComponent(build.appSlug)}&build=${encodeURIComponent(build.id)}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "w-full sm:w-auto"
                        )}
                      >
                        Details
                      </Link>
                      <a
                        href={getBuildDownloadUrl(build.appSlug, build.id)}
                        className={cn(
                          buttonVariants({ variant: "default", size: "sm" }),
                          "w-full sm:w-auto"
                        )}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </section>
        ) : null}
      </main>
    </div>
  );
}
