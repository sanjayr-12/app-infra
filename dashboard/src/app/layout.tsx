import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "App Builds — Distribution",
  description: "Application build distribution dashboard backed by Cloudflare R2 and Access.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen overflow-x-clip bg-background text-foreground selection:bg-primary/25">
        {children}
      </body>
    </html>
  );
}
