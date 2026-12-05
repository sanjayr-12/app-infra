import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppDetailClient } from "@/components/app-detail-client";
import { HomeDashboard } from "@/components/home-dashboard";

const mockSearchParams = new URLSearchParams("slug=my-awesome-app");

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("HomeDashboard", () => {
  beforeEach(() => {
    mockSearchParams.set("slug", "my-awesome-app");
    mockSearchParams.delete("build");
  });

  it("renders loading skeletons then displays apps, recent builds, and download links", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          totalApps: 1,
          totalBuilds: 3,
          apps: [
            {
              slug: "my-awesome-app",
              name: "My Awesome App",
              totalBuilds: 3,
              latestBuild: {
                id: "1002-1",
                version: "1.2.0",
                platform: "android",
                artifactType: "apk",
                sizeBytes: 44040192,
                arch: "arm64-v8a",
                commitMessage: "Improve offline cache",
                createdAt: "2026-12-02T10:00:00Z",
              },
            },
          ],
          recentBuilds: [
            {
              id: "1002-1",
              appSlug: "my-awesome-app",
              appName: "My Awesome App",
              version: "1.2.0",
              platform: "android",
              artifactType: "apk",
              filename: "app-release.apk",
              sizeBytes: 44040192,
              contentType: "application/vnd.android.package-archive",
              sha256: "abcdef1234567890",
              branch: "main",
              commit: "deadbeef1234",
              commitMessage: "Improve offline cache",
              createdAt: "2026-12-02T10:00:00Z",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    render(<HomeDashboard />);

    await waitFor(() => {
      expect(screen.getAllByText("My Awesome App").length).toBeGreaterThan(0);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/apps",
      expect.objectContaining({
        headers: expect.objectContaining({
          "X-Requested-With": "XMLHttpRequest",
        }),
      })
    );

    const downloadLinks = screen.getAllByRole("link", { name: /Download/i });
    expect(downloadLinks[0]).toHaveAttribute(
      "href",
      "/api/apps/my-awesome-app/builds/1002-1/download"
    );

    const searchInput = screen.getByLabelText("Search applications");
    fireEvent.change(searchInput, { target: { value: "nonexistent" } });
    expect(
      screen.getByText("No applications match your current search or platform filter.")
    ).toBeInTheDocument();
  });

  it("displays empty state when no apps are published", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          apps: [],
          totalApps: 0,
          totalBuilds: 0,
          recentBuilds: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    render(<HomeDashboard />);
    await waitFor(() => {
      expect(screen.getByText("No builds published yet")).toBeInTheDocument();
    });
  });

  it("shows session expired prompt on 401/403 API response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Authentication required" }), { status: 401 })
    );

    render(<HomeDashboard />);
    await waitFor(() => {
      expect(screen.getByText("Session expired")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Sign in again/i })).toBeInTheDocument();
  });

  it("shows recoverable error state when API returns 500", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Storage temporarily unavailable" }), { status: 500 })
    );

    render(<HomeDashboard />);
    await waitFor(() => {
      expect(screen.getByText("Unable to load builds")).toBeInTheDocument();
      expect(screen.getByText("Storage temporarily unavailable")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });
});

describe("AppDetailClient", () => {
  it("loads build history, build manifest details, and provides direct download", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/apps/my-awesome-app/builds?")) {
        return new Response(
          JSON.stringify({
            app: {
              slug: "my-awesome-app",
              name: "My Awesome App",
              totalBuilds: 2,
              latestBuild: {
                id: "1002-1",
                appSlug: "my-awesome-app",
                appName: "My Awesome App",
                version: "1.2.0",
                platform: "android",
                artifactType: "apk",
                filename: "app-release.apk",
                sizeBytes: 44040192,
                contentType: "application/vnd.android.package-archive",
                sha256: "sha-new",
                createdAt: "2026-12-02T10:00:00Z",
              },
            },
            builds: [
              {
                id: "1002-1",
                appSlug: "my-awesome-app",
                appName: "My Awesome App",
                version: "1.2.0",
                platform: "android",
                artifactType: "apk",
                filename: "app-release.apk",
                sizeBytes: 44040192,
                contentType: "application/vnd.android.package-archive",
                sha256: "sha-new",
                branch: "main",
                commitMessage: "Release 1.2.0",
                createdAt: "2026-12-02T10:00:00Z",
              },
              {
                id: "1001-1",
                appSlug: "my-awesome-app",
                appName: "My Awesome App",
                version: "1.1.0",
                platform: "android",
                artifactType: "apk",
                filename: "app-release.apk",
                sizeBytes: 41943040,
                contentType: "application/vnd.android.package-archive",
                sha256: "sha-old",
                branch: "main",
                commitMessage: "Release 1.1.0",
                createdAt: "2026-12-01T10:00:00Z",
              },
            ],
            pagination: {
              page: 1,
              limit: 20,
              total: 2,
              totalPages: 1,
              hasNext: false,
              hasPrev: false,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url === "/api/apps/my-awesome-app/builds/1002-1") {
        return new Response(
          JSON.stringify({
            schemaVersion: 1,
            app: { name: "My Awesome App", slug: "my-awesome-app" },
            build: {
              id: "1002-1",
              version: "1.2.0",
              platform: "android",
              artifactType: "apk",
              filename: "app-release.apk",
              sizeBytes: 44040192,
              contentType: "application/vnd.android.package-archive",
              sha256: "deadbeefcafebabe1234567890",
            },
            source: {
              repository: "example/my-awesome-app",
              branch: "main",
              commit: "1234567890abcdef",
              commitMessage: "Release 1.2.0",
              workflowRunId: "1002",
              workflowRunNumber: 5,
              runAttempt: 1,
            },
            createdAt: "2026-12-02T10:00:00Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response("Not found", { status: 404 });
    });

    render(<AppDetailClient />);

    await waitFor(() => {
      expect(screen.getByText("My Awesome App")).toBeInTheDocument();
      expect(screen.getByText("deadbeefcafebabe1234567890")).toBeInTheDocument();
    });

    const primaryDownload = screen.getByRole("link", { name: /Download APK/i });
    expect(primaryDownload).toHaveAttribute(
      "href",
      "/api/apps/my-awesome-app/builds/1002-1/download"
    );

    const historyHeading = screen.getByRole("heading", { name: /Build History/i });
    const historySection = historyHeading.closest("section");
    expect(historySection).toHaveClass("min-w-0");
    expect(historySection?.parentElement).toHaveClass("grid-cols-1");
  });

  it("applies mobile single-column grid and min-w-0 constraints for long commit text", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          totalApps: 1,
          totalBuilds: 1,
          apps: [
            {
              slug: "mini-workspace-very-long-application-slug-for-overflow-testing",
              name: "Mini Workspace Long Application Name",
              totalBuilds: 1,
              latestBuild: {
                id: "1003-1",
                version: "1.2.3",
                platform: "android",
                artifactType: "apk",
                sizeBytes: 33030144,
                arch: "arm64-v8a",
                commitMessage:
                  "add shared screen header, fix options title under status bar, bump to 1.2.3 and test very long unbreakable token https://example.com/very/long/url/segment",
                createdAt: "2026-12-05T05:00:00Z",
              },
            },
          ],
          recentBuilds: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    render(<HomeDashboard />);

    await waitFor(() => {
      expect(screen.getByText("Mini Workspace Long Application Name")).toBeInTheDocument();
    });

    const appsHeading = screen.getByRole("heading", { name: /Applications \(1\)/i });
    const appsGrid = appsHeading.nextElementSibling;
    expect(appsGrid).toHaveClass("grid-cols-1", "md:grid-cols-2");
    expect(appsGrid?.firstElementChild).toHaveClass("min-w-0");
  });
});
