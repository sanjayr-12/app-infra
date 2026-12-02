import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: {
        configPath: "./wrangler.jsonc",
      },
      miniflare: {
        bindings: {
          ACCESS_TEAM_DOMAIN: "https://example-team.cloudflareaccess.com",
          ACCESS_POLICY_AUD: "test-policy-aud-tag",
        },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});
