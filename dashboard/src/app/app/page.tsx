import { Suspense } from "react";
import { AppDetailClient } from "@/components/app-detail-client";
import { DashboardHeader } from "@/components/dashboard-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function AppDetailFallback() {
  return (
    <div className="min-h-screen w-full min-w-0 bg-background">
      <DashboardHeader />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-3.5 py-6 sm:px-4">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48 max-w-full" />
            <Skeleton className="h-4 w-32 max-w-full" />
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<AppDetailFallback />}>
      <AppDetailClient />
    </Suspense>
  );
}
