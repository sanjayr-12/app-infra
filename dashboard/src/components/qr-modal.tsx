"use client";

import { QRCodeSVG } from "qrcode.react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QrModal({
  open,
  title,
  url,
  onClose,
}: {
  open: boolean;
  title: string;
  url: string;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-xs rounded-xl border border-border bg-card p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold truncate">{title}</h2>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close QR dialog">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-xl bg-white p-3">
            <QRCodeSVG value={url} size={196} level="M" />
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Scan with your phone camera to open this build directly in your authenticated mobile browser.
          </p>
        </div>
      </div>
    </div>
  );
}
