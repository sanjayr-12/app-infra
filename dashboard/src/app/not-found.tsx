import Link from "next/link";
import { DashboardHeader } from "@/components/dashboard-shell";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen w-full min-w-0 bg-background">
      <DashboardHeader />
      <main className="mx-auto w-full max-w-xl px-3.5 py-12 sm:px-4">
        <Card>
          <CardContent className="space-y-4 py-10 text-center">
            <h1 className="text-lg font-semibold">Page not found</h1>
            <p className="text-sm text-muted-foreground">
              The requested page does not exist in this distribution dashboard.
            </p>
            <Link href="/" className={buttonVariants({ variant: "default" })}>
              Go to applications
            </Link>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
