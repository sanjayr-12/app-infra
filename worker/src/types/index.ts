export interface ManifestApp {
  name: string;
  slug: string;
}

export interface ManifestBuild {
  id: string;
  version: string;
  platform: string;
  artifactType: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
  sha256: string;
  arch?: string;
}

export interface ManifestSource {
  repository: string;
  branch: string;
  commit: string;
  commitMessage?: string;
  workflowRunId: string;
  workflowRunNumber: number;
  runAttempt: number;
}

export interface BuildManifest {
  schemaVersion: 1;
  app: ManifestApp;
  build: ManifestBuild;
  source: ManifestSource;
  notes?: string;
  createdAt: string;
}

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

export interface AccessIdentity {
  email?: string;
  sub?: string;
}
