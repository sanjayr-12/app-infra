import { Badge } from "@/components/ui/badge";

const PLATFORM_STYLES: Record<string, "emerald" | "sky" | "amber" | "violet" | "secondary"> = {
  android: "emerald",
  ios: "sky",
  linux: "amber",
  macos: "violet",
  windows: "sky",
  web: "secondary",
};

export function PlatformBadge({
  platform,
  artifactType,
  arch,
}: {
  platform: string;
  artifactType?: string;
  arch?: string;
}) {
  const variant = PLATFORM_STYLES[platform.toLowerCase()] ?? "secondary";
  return (
    <div className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
      <Badge variant={variant} className="max-w-full truncate uppercase tracking-wide text-[11px]">
        {platform}
      </Badge>
      {artifactType ? (
        <Badge variant="outline" className="max-w-full truncate uppercase text-[11px]">
          {artifactType}
        </Badge>
      ) : null}
      {arch ? (
        <Badge variant="outline" className="max-w-full truncate font-mono text-[11px]">
          {arch}
        </Badge>
      ) : null}
    </div>
  );
}
