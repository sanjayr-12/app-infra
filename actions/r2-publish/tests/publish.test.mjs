import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { runPublish } from "../scripts/publish.mjs";

const tempDirs = [];

function createTempWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "r2-publish-test-"));
  tempDirs.push(dir);
  return dir;
}

function makeBaseEnv(dir, artifactPath, extra = {}) {
  const outputPath = path.join(dir, "github-output.txt");
  fs.writeFileSync(outputPath, "", "utf8");
  return {
    PATH: process.env.PATH ?? "",
    R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    R2_ACCESS_KEY_ID: "test-access-key-id",
    R2_SECRET_ACCESS_KEY: "test-secret-access-key",
    R2_BUCKET: "app-builds",
    INPUT_APP_NAME: "My Awesome App",
    INPUT_APP_SLUG: "my-awesome-app",
    INPUT_PLATFORM: "android",
    INPUT_ARTIFACT_TYPE: "apk",
    INPUT_ARTIFACT_PATH: artifactPath,
    INPUT_VERSION: "1.2.3",
    INPUT_BUILD_ID: "1001-1",
    INPUT_CONTENT_TYPE: "application/vnd.android.package-archive",
    INPUT_ALLOW_OVERWRITE: "false",
    GITHUB_REPOSITORY: "example-user/my-awesome-app",
    GITHUB_REF_NAME: "main",
    GITHUB_SHA: "abcdef1234567890abcdef1234567890abcdef12",
    GITHUB_RUN_ID: "1001",
    GITHUB_RUN_NUMBER: "42",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_OUTPUT: outputPath,
    ...extra,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("r2-publish action script", () => {
  it("fails when R2 credentials are missing", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const env = makeBaseEnv(dir, artifact, { R2_SECRET_ACCESS_KEY: "" });
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /Missing required R2 credentials/);
  });

  it("fails when artifact file is missing", async () => {
    const dir = createTempWorkspace();
    const env = makeBaseEnv(dir, path.join(dir, "missing.apk"));
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /Artifact file does not exist/);
  });

  it("fails on invalid app-slug", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const env = makeBaseEnv(dir, artifact, { INPUT_APP_SLUG: "../Invalid_Slug" });
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /Invalid input app-slug/);
  });

  it("fails on invalid build-id", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const env = makeBaseEnv(dir, artifact, { INPUT_BUILD_ID: "1001/../bad" });
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /Invalid input build-id/);
  });

  it("fails when required metadata like version is missing", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const env = makeBaseEnv(dir, artifact, { INPUT_VERSION: "   " });
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /Missing required input: version/);
  });

  it("refuses custom filename colliding with manifest.json", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const env = makeBaseEnv(dir, artifact, { INPUT_FILENAME: "manifest.json" });
    await assert.rejects(() => runPublish({ env, execAws: () => ({ status: 0, stdout: "", stderr: "" }) }), /cannot be manifest\.json/);
  });

  it("refuses overwriting an existing build when allow-overwrite is false", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app.apk");
    fs.writeFileSync(artifact, "apk-bytes");

    const calls = [];
    const execAws = (args) => {
      calls.push(args);
      if (args[0] === "s3api" && args[1] === "head-object") {
        return { status: 0, stdout: "{}", stderr: "" };
      }
      return { status: 0, stdout: "", stderr: "" };
    };

    const env = makeBaseEnv(dir, artifact);
    await assert.rejects(() => runPublish({ env, execAws }), /refusing to overwrite existing build/);
    assert.equal(calls.length, 1);
  });

  it("does not upload manifest if artifact upload fails and redacts secrets", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app-release.apk");
    fs.writeFileSync(artifact, "apk-binary-content");

    const calls = [];
    const execAws = (args) => {
      calls.push(args);
      if (args[0] === "s3api" && args[1] === "head-object") {
        return { status: 254, stdout: "", stderr: "An error occurred (404) when calling the HeadObject operation: Not Found" };
      }
      if (args[0] === "s3" && args[1] === "cp" && args[2] === path.resolve(artifact)) {
        return { status: 1, stdout: "", stderr: "upload error with test-secret-access-key" };
      }
      throw new Error("Should not upload manifest after artifact upload failure");
    };

    const env = makeBaseEnv(dir, artifact);
    let caughtError;
    try {
      await runPublish({ env, execAws });
    } catch (err) {
      caughtError = err;
    }

    assert.ok(caughtError);
    assert.match(caughtError.message, /Artifact upload failed/);
    assert.ok(!caughtError.message.includes("test-secret-access-key"));
    assert.ok(caughtError.message.includes("[REDACTED]"));
    assert.equal(calls.length, 2);
  });

  it("surfaces manifest upload failure cleanly", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app-release.apk");
    fs.writeFileSync(artifact, "apk-binary-content");

    let cpCount = 0;
    const execAws = (args) => {
      if (args[0] === "s3api" && args[1] === "head-object") {
        return { status: 254, stdout: "", stderr: "404 Not Found" };
      }
      if (args[0] === "s3" && args[1] === "cp") {
        cpCount += 1;
        if (cpCount === 2) {
          return { status: 1, stdout: "", stderr: "manifest network timeout" };
        }
        return { status: 0, stdout: "", stderr: "" };
      }
      return { status: 0, stdout: "", stderr: "" };
    };

    const env = makeBaseEnv(dir, artifact);
    await assert.rejects(() => runPublish({ env, execAws }), /Manifest upload failed after artifact upload/);
  });

  it("uploads artifact then manifest, computes SHA-256, and writes non-sensitive outputs", async () => {
    const dir = createTempWorkspace();
    const artifact = path.join(dir, "app-release.apk");
    const payload = Buffer.from("synthetic-apk-payload-for-testing");
    fs.writeFileSync(artifact, payload);
    const expectedSha = createHash("sha256").update(payload).digest("hex");

    const calls = [];
    let uploadedManifest;
    const execAws = (args, awsEnv) => {
      calls.push({ args, awsEnv });
      if (args[0] === "s3api" && args[1] === "head-object") {
        return { status: 254, stdout: "", stderr: "404 Not Found" };
      }
      if (args[0] === "s3" && args[1] === "cp" && args[2].endsWith("manifest.json")) {
        uploadedManifest = JSON.parse(fs.readFileSync(args[2], "utf8"));
      }
      return { status: 0, stdout: "", stderr: "" };
    };

    const logs = [];
    const env = makeBaseEnv(dir, artifact, {
      INPUT_ARCH: "arm64-v8a",
      INPUT_COMMIT_MESSAGE: "Fix Android startup crash\n\nDetailed commit body ignored",
    });

    const result = await runPublish({
      env,
      execAws,
      now: () => "2026-12-02T10:00:00.000Z",
      log: (msg) => logs.push(msg),
    });

    assert.equal(calls.length, 3);
    assert.equal(calls[1].args[3], "s3://app-builds/apps/my-awesome-app/builds/1001-1/app-release.apk");
    assert.equal(calls[2].args[3], "s3://app-builds/apps/my-awesome-app/builds/1001-1/manifest.json");
    assert.equal(calls[1].awsEnv.AWS_DEFAULT_REGION, "auto");
    assert.equal(calls[1].awsEnv.AWS_ACCESS_KEY_ID, "test-access-key-id");

    assert.deepEqual(result.outputs, {
      "object-key": "apps/my-awesome-app/builds/1001-1/app-release.apk",
      "manifest-key": "apps/my-awesome-app/builds/1001-1/manifest.json",
      sha256: expectedSha,
      "size-bytes": String(payload.length),
    });

    assert.equal(uploadedManifest.schemaVersion, 1);
    assert.equal(uploadedManifest.app.name, "My Awesome App");
    assert.equal(uploadedManifest.app.slug, "my-awesome-app");
    assert.equal(uploadedManifest.build.sha256, expectedSha);
    assert.equal(uploadedManifest.build.sizeBytes, payload.length);
    assert.equal(uploadedManifest.build.arch, "arm64-v8a");
    assert.equal(uploadedManifest.source.commitMessage, "Fix Android startup crash");
    assert.equal(uploadedManifest.createdAt, "2026-12-02T10:00:00.000Z");

    const outputContents = fs.readFileSync(env.GITHUB_OUTPUT, "utf8");
    assert.match(outputContents, /^object-key=apps\/my-awesome-app\/builds\/1001-1\/app-release\.apk$/m);
    assert.match(outputContents, /^manifest-key=apps\/my-awesome-app\/builds\/1001-1\/manifest\.json$/m);
    assert.match(outputContents, new RegExp(`^sha256=${expectedSha}$`, "m"));
    assert.match(outputContents, new RegExp(`^size-bytes=${payload.length}$`, "m"));

    assert.ok(!logs.join("\n").includes("test-secret-access-key"));
    assert.ok(!logs.join("\n").includes("0123456789abcdef0123456789abcdef"));
  });
});
