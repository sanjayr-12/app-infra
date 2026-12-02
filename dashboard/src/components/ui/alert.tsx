import * as React from "react";
import { cn } from "@/lib/utils";

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { variant?: "default" | "destructive" }
>(({ className, variant = "default", ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(
      "relative w-full rounded-xl border p-4 text-sm",
      variant === "destructive"
        ? "border-destructive/40 bg-destructive/10 text-red-200"
        : "border-border bg-card text-card-foreground",
      className
    )}
    {...props}
  />
));
Alert.displayName = "Alert";

export { Alert };
