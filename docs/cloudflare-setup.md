# Cloudflare Setup (Free Tier)

All services used below operate within Cloudflare's Free tiers (\$0/month within quotas: Workers Free 100k req/day & 10 ms CPU, R2 Free 10 GB-month & 1M Class A / 10M Class B ops, Zero Trust Free up to 50 users). Cloudflare requires a payment method on file to activate R2 and Zero Trust Free.

## 1. Private R2 Bucket

1. In Cloudflare Dashboard → **R2 Object Storage**, create a bucket named `app-builds`.
2. Keep **Public Access**, **Public Development URL (`r2.dev`)**, and public custom domains **disabled**.
3. Under bucket **Settings → Object lifecycle rules**, add an expiration rule on prefix `apps/` (e.g., 60 or 90 days) to stay within the 10 GB free allowance.

## 2. Bucket-Scoped R2 API Token

1. Go to **R2 Object Storage → Manage R2 API Tokens → Create API token**.
2. Set permission to **Object Read & Write** and scope it to **Apply to specific buckets only** → `app-builds`.
3. Record `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and your Cloudflare `R2_ACCOUNT_ID` from the R2 overview panel.

## 3. Initial Deploy (Wrangler CLI)

Create `worker/.dev.vars` (gitignored) with temporary placeholder values so the initial Worker deployment satisfies `secrets.required` while failing closed:

```dotenv
ACCESS_TEAM_DOMAIN=https://pending.cloudflareaccess.com
ACCESS_POLICY_AUD=pending
```

Build the dashboard and deploy the Worker:

```sh
cd dashboard
npm ci
npm run build

cd ../worker
npm ci
npx wrangler login
npx wrangler deploy --secrets-file .dev.vars
```

Note the deployed Worker URL (`https://app-infra.<subdomain>.workers.dev`).

## 4. Cloudflare Access

1. If Zero Trust has not been initialized on your account, select **Zero Trust** in the Cloudflare Dashboard, pick a team name, and select the **Zero Trust Free** plan.
2. Open **Workers & Pages → `app-infra` → Access** tab → click **Protect this Worker behind Access**.
3. Choose **All traffic**, set an **Allow** rule using the **`Emails`** selector (exact email match, not `Emails ending in`) for your own email address, and click **Apply Access**.
4. In **Zero Trust → Access controls → Applications → `app-infra - Cloudflare Workers` → Overview**, copy:
   - **Application Audience (AUD) Tag → Token** (`ACCESS_POLICY_AUD`)
   - **Team Domain** (`https://<your-team-name>.cloudflareaccess.com` → `ACCESS_TEAM_DOMAIN`)
5. Under the **Domains** tab on the Worker, ensure **Preview** URLs remain disabled (and optionally attach a custom domain and disable `workers.dev`).

## 5. Worker Secrets

```sh
cd worker
npx wrangler secret put ACCESS_TEAM_DOMAIN
npx wrangler secret put ACCESS_POLICY_AUD
```

Update `worker/.dev.vars` with the real `https://<your-team-name>.cloudflareaccess.com` and AUD token for local `wrangler dev`.
