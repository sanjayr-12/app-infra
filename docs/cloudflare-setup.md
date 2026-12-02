# Cloudflare Setup (Free Tier)

All services used below operate within Cloudflare's Free tiers (\$0/month within quotas: Workers Free 100k req/day & 10 ms CPU, R2 Free 10 GB-month & 1M Class A / 10M Class B ops, Zero Trust Free up to 50 users). Cloudflare requires a payment method on file to activate R2 and Zero Trust Free.

## 1. Private R2 Bucket

1. In Cloudflare Dashboard → **R2 Object Storage**, create a bucket named `app-builds`.
2. Keep **Public Access**, **`r2.dev` subdomain**, and public custom domains **disabled**.
3. Under bucket **Settings → Object lifecycle rules**, add an expiration rule on prefix `apps/` (e.g., 60 or 90 days) to stay within the 10 GB free allowance.

## 2. Bucket-Scoped R2 API Token

1. Go to **R2 Object Storage → Manage R2 API Tokens → Create API token**.
2. Set permission to **Object Read & Write** and scope it to **Apply to specific buckets only** → `app-builds`.
3. Record `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and your Cloudflare `R2_ACCOUNT_ID` from the R2 overview panel.

## 3. Initial Deploy (Wrangler CLI)

```sh
cd dashboard
npm ci
npm run build

cd ../worker
npm ci
npx wrangler login
npm run deploy
```

Note the deployed Worker URL (`https://app-infra.<subdomain>.workers.dev`).

## 4. Cloudflare Access

### Option A: Free `*.workers.dev` Route
1. Open **Workers & Pages → `app-infra` → Settings → Domains & Routes**.
2. Click **Enable Cloudflare Access** on the `workers.dev` route, then **Manage Cloudflare Access**.
3. Create an **Allow** policy for your email (One-time PIN or GitHub/Google IdP).
4. In **Zero Trust → Access controls → Applications → `app-infra` → Overview**, copy:
   - **Application Audience (AUD) Tag** (`ACCESS_POLICY_AUD`)
   - **Team Domain** (`https://<team-name>.cloudflareaccess.com` → `ACCESS_TEAM_DOMAIN`)

### Option B: Custom Domain
1. Add your hostname under **Workers & Pages → `app-infra` → Settings → Domains & Routes**, then disable `workers.dev`.
2. In **Zero Trust → Access controls → Applications → Add an application → Self-hosted**, configure the hostname covering `/*` and `/api/*`, attach your Allow policy, and copy `ACCESS_POLICY_AUD` and `ACCESS_TEAM_DOMAIN`.

## 5. Worker Secrets

```sh
cd worker
npx wrangler secret put ACCESS_TEAM_DOMAIN
npx wrangler secret put ACCESS_POLICY_AUD
```

For local `wrangler dev`, copy `worker/.dev.vars.example` to `worker/.dev.vars` and fill in both values.
