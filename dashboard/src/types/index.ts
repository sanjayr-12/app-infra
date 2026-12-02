export interface BuildSummary {
  id: string;
  appSlug: string;
  appName: string;
  version: string;
  platform: string;
  artifactType: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
  sha256: string;
  arch?: string;
  branch?: string;
  commit?: string;
  commitMessage?: string;
  createdAt: string;
}

export interface AppSummary {
  slug: string;
  name: string;
  totalBuilds: number;
  latestBuild: {
    id: string;
    version: string;
    platform: string;
    artifactType: string;
    sizeBytes: number;
    arch?: string;
    commitMessage?: string;
    createdAt: string;
  };
}

export interface AppsOverviewResponse {
  apps: AppSummary[];
  totalApps: number;
  totalBuilds: number;
  recentBuilds: BuildSummary[];
}

export interface AppBuildsResponse {
  app: {
    slug: string;
    name: string;
    totalBuilds: number;
    latestBuild: BuildSummary;
  };
  builds: BuildSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface BuildManifest {
  schemaVersion: 1;
  app: {
    name: string;
    slug: string;
  };
  build: {
    id: string;
    version: string;
    platform: string;
    artifactType: string;
    filename: string;
    sizeBytes: number;
    contentType: string;
    sha256: string;
    arch?: string;
  };
  source: {
    repository: string;
    branch: string;
    commit: string;
    commitMessage?: string;
    workflowRunId: string;
    workflowRunNumber: number;
    runAttempt: number;
  };
  notes?: string;
  createdAt: string;
}
