import { Suspense } from "react";
import { AppDetailClient } from "@/components/app-detail-client";
import { DashboardHeader } from "@/components/dashboard-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function AppDetailFallback() {
  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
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
