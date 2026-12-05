import { AlertTriangle, LogIn, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function ErrorBanner({
  message,
  isAuthExpired = false,
  onRetry,
}: {
  message: string;
  isAuthExpired?: boolean;
  onRetry?: () => void;
}) {
  return (
    <Alert variant="destructive" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-red-100">
            {isAuthExpired ? "Session expired" : "Unable to load builds"}
          </p>
          <p className="break-words text-xs text-red-200/80">{message}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {isAuthExpired ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign in again
          </Button>
        ) : onRetry ? (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" />
            Retry
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}
