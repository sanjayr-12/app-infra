"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  GitBranch,
  GitCommit,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { DashboardHeader } from "@/components/dashboard-shell";
import { ErrorBanner } from "@/components/error-banner";
import { PlatformBadge } from "@/components/platform-badge";
import { QrModal } from "@/components/qr-modal";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError,
  fetchAppBuilds,
  fetchBuildManifest,
  getBuildDownloadUrl,
} from "@/lib/api";
import {
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  shortSha,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppBuildsResponse, BuildManifest } from "@/types";

export function AppDetailClient() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug")?.trim() ?? "";
  const requestedBuildId = searchParams.get("build")?.trim() ?? "";

  const [page, setPage] = useState(1);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [data, setData] = useState<AppBuildsResponse | null>(null);
  const [selectedBuildId, setSelectedBuildId] = useState<string>("");
  const [manifest, setManifest] = useState<BuildManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [manifestLoading, setManifestLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ message: string; isAuthExpired: boolean } | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const loadBuilds = useCallback(
    async (targetPage: number, isRefresh = false) => {
      if (!slug) {
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchAppBuilds(slug, { page: targetPage, limit: 20 });
        setData(res);
        setSelectedBuildId((prev) => {
          if (requestedBuildId && res.builds.some((b) => b.id === requestedBuildId)) {
            return requestedBuildId;
          }
          if (prev && res.builds.some((b) => b.id === prev)) {
            return prev;
          }
          return res.builds[0]?.id ?? requestedBuildId ?? "";
        });
      } catch (err) {
        if (err instanceof ApiError) {
          setError({ message: err.message, isAuthExpired: err.isAuthExpired });
        } else {
          setError({
            message: err instanceof Error ? err.message : "Failed to load application builds",
            isAuthExpired: false,
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [requestedBuildId, slug]
  );

  useEffect(() => {
    void loadBuilds(page, false);
  }, [loadBuilds, page]);

  useEffect(() => {
    if (!slug || !selectedBuildId) {
      setManifest(null);
      return;
    }

    let cancelled = false;
    setManifestLoading(true);
    fetchBuildManifest(slug, selectedBuildId)
      .then((m) => {
        if (!cancelled) {
          setManifest(m);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setManifest(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setManifestLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBuildId, slug]);

  const sortedBuilds = useMemo(() => {
    const items = [...(data?.builds ?? [])];
    if (sortOrder === "oldest") {
      items.reverse();
    }
    return items;
  }, [data?.builds, sortOrder]);

  const selectedSummary = useMemo(() => {
    return (
      data?.builds.find((b) => b.id === selectedBuildId) ??
      data?.app.latestBuild ??
      null
    );
  }, [data, selectedBuildId]);

  const activeSha = manifest?.build.sha256 ?? selectedSummary?.sha256 ?? "";

  const handleCopySha = async () => {
    if (!activeSha || !navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(activeSha);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 1800);
  };

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined" || !slug || !selectedBuildId) {
      return "";
    }
    return `${window.location.origin}/app?slug=${encodeURIComponent(slug)}&build=${encodeURIComponent(
      selectedBuildId
    )}`;
  }, [selectedBuildId, slug]);

  if (!slug) {
    return (
      <div className="min-h-screen bg-background">
        <DashboardHeader />
        <main className="mx-auto max-w-4xl px-4 py-8">
          <Card>
            <CardContent className="space-y-4 py-10 text-center">
              <p className="text-sm text-muted-foreground">No application specified.</p>
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                <ArrowLeft className="h-4 w-4" />
                Back to applications
              </Link>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader onRefresh={() => void loadBuilds(page, true)} isRefreshing={refreshing} />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5 pb-14">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 text-muted-foreground")}
          >
            <ArrowLeft className="h-4 w-4" />
            All apps
          </Link>
        </div>

        {error ? (
          <ErrorBanner
            message={error.message}
            isAuthExpired={error.isAuthExpired}
            onRetry={() => void loadBuilds(page, false)}
          />
        ) : null}

        {loading ? (
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        ) : data ? (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-xl">{data.app.name}</CardTitle>
                  <CardDescription className="font-mono text-xs">{data.app.slug}</CardDescription>
                </div>
                <PlatformBadge
                  platform={data.app.latestBuild.platform}
                  artifactType={data.app.latestBuild.artifactType}
                  arch={data.app.latestBuild.arch}
                />
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                <div className="text-[11px] text-muted-foreground">Total Builds</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{data.app.totalBuilds}</div>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                <div className="text-[11px] text-muted-foreground">Latest Version</div>
                <div className="mt-1 font-mono text-base font-semibold">
                  v{data.app.latestBuild.version}
                </div>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                <div className="text-[11px] text-muted-foreground">Platform</div>
                <div className="mt-1 text-base font-semibold capitalize">
                  {data.app.latestBuild.platform}
                </div>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                <div className="text-[11px] text-muted-foreground">Latest Build Date</div>
                <div className="mt-1 text-sm font-medium">
                  {formatRelativeTime(data.app.latestBuild.createdAt)}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {!loading && data ? (
          <div className="grid gap-5 lg:grid-cols-5">
            <section className="lg:col-span-2 lg:order-2">
              {selectedSummary ? (
                <Card className="sticky top-18 border-primary/25">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">
                          Build v{manifest?.build.version ?? selectedSummary.version}
                        </CardTitle>
                        <CardDescription className="font-mono text-xs">
                          ID: {selectedSummary.id}
                        </CardDescription>
                      </div>
                      <PlatformBadge
                        platform={manifest?.build.platform ?? selectedSummary.platform}
                        artifactType={manifest?.build.artifactType ?? selectedSummary.artifactType}
                        arch={manifest?.build.arch ?? selectedSummary.arch}
                      />
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {(manifest?.source.commitMessage || selectedSummary.commitMessage) ? (
                      <p className="rounded-lg border border-border/70 bg-background/60 p-3 text-xs sm:text-sm text-foreground">
                        {manifest?.source.commitMessage ?? selectedSummary.commitMessage}
                      </p>
                    ) : null}

                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Filename</dt>
                        <dd className="mt-0.5 font-mono truncate">
                          {manifest?.build.filename ?? selectedSummary.filename}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">File Size</dt>
                        <dd className="mt-0.5 font-medium">
                          {formatBytes(manifest?.build.sizeBytes ?? selectedSummary.sizeBytes)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Built At</dt>
                        <dd className="mt-0.5">
                          {formatDateTime(manifest?.createdAt ?? selectedSummary.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Branch</dt>
                        <dd className="mt-0.5 flex items-center gap-1 font-mono truncate">
                          <GitBranch className="h-3 w-3 shrink-0 text-muted-foreground" />
                          {manifest?.source.branch ?? selectedSummary.branch ?? "unknown"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Commit SHA</dt>
                        <dd className="mt-0.5 flex items-center gap-1 font-mono">
                          <GitCommit className="h-3 w-3 shrink-0 text-muted-foreground" />
                          {shortSha(manifest?.source.commit ?? selectedSummary.commit, 10)}
                        </dd>
                      </div>
                      {manifest ? (
                        <div>
                          <dt className="text-muted-foreground">Workflow Run</dt>
                          <dd className="mt-0.5 font-mono">
                            #{manifest.source.workflowRunNumber} (attempt {manifest.source.runAttempt})
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    {manifest?.notes ? (
                      <div className="text-xs">
                        <div className="text-muted-foreground">Notes</div>
                        <p className="mt-1 whitespace-pre-wrap text-foreground/90">{manifest.notes}</p>
                      </div>
                    ) : null}

                    <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/60 p-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                          SHA-256 Checksum
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopySha()}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                        >
                          {copiedSha ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      {manifestLoading && !activeSha ? (
                        <Skeleton className="h-4 w-full" />
                      ) : (
                        <p className="break-all font-mono text-[11px] text-foreground/85">
                          {activeSha}
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <a
                        href={getBuildDownloadUrl(slug, selectedSummary.id)}
                        className={cn(
                          buttonVariants({ variant: "default", size: "lg" }),
                          "flex-1 text-center font-semibold"
                        )}
                      >
                        <Download className="h-4 w-4" />
                        Download {selectedSummary.artifactType.toUpperCase()}
                      </a>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setQrOpen(true)}
                        aria-label="Show QR code for mobile download"
                      >
                        <QrCode className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </section>

            <section className="space-y-3 lg:col-span-3 lg:order-1">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Build History ({data.pagination.total})
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
                  }
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  {sortOrder === "newest" ? "Newest first" : "Oldest first"}
                </Button>
              </div>

              <Card>
                <div className="divide-y divide-border/80">
                  {sortedBuilds.map((build) => {
                    const isSelected = build.id === selectedSummary?.id;
                    return (
                      <div
                        key={build.id}
                        className={cn(
                          "flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                          isSelected ? "bg-primary/5" : "hover:bg-secondary/40"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedBuildId(build.id)}
                          className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold">
                              v{build.version}
                            </span>
                            <PlatformBadge
                              platform={build.platform}
                              artifactType={build.artifactType}
                              arch={build.arch}
                            />
                            <span className="font-mono text-[11px] text-muted-foreground">
                              #{build.id}
                            </span>
                          </div>
                          {build.commitMessage ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {build.commitMessage}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span>{formatBytes(build.sizeBytes)}</span>
                            <span>{formatRelativeTime(build.createdAt)}</span>
                            {build.branch ? <span className="font-mono">{build.branch}</span> : null}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-2">
                          <a
                            href={getBuildDownloadUrl(slug, build.id)}
                            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {data.pagination.totalPages > 1 ? (
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!data.pagination.hasPrev}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {data.pagination.page} of {data.pagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!data.pagination.hasNext}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}
      </main>

      <QrModal
        open={qrOpen}
        title={
          selectedSummary ? `${data?.app.name ?? slug} v${selectedSummary.version}` : "Build QR"
        }
        url={shareUrl}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
