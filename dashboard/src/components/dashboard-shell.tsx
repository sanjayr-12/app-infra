import Link from "next/link";
import { PackageCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardHeader({
  onRefresh,
  isRefreshing = false,
}: {
  onRefresh?: () => void;
  isRefreshing?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-3.5 sm:px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary border border-primary/25">
            <PackageCheck className="h-4 w-4" />
          </span>
          <span className="truncate text-sm sm:text-base">App Builds</span>
        </Link>

        {onRefresh ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh builds"
            className="shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
