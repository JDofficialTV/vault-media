# VAULT — Brand Media Database
### Black & White · 100% Free Stack · Live Sync Across All Devices

---

## Architecture (all free)

```
Browser → Vercel (hosting, free)
        → Cloudflare Worker (upload proxy, free)
              → Cloudflare R2 (file storage, 10GB free)
        → Supabase (database + live sync, free)
```

- **Vercel** — hosts the app, gives you a public URL
- **Cloudflare R2** — stores the actual files (10 GB free forever, no egress fees)
- **Cloudflare Worker** — secure middleman so R2 keys never touch the browser (free: 100k requests/day)
- **Supabase** — stores file metadata + powers live sync across devices (free tier)

---

## Step 1 — Supabase setup (~5 min)

1. Go to https://supabase.com → sign up → **New Project**
2. Name it `vault` → pick a region → set a DB password → Create
3. Wait ~2 min for it to spin up
4. Go to **SQL Editor → New query**, paste and run:

```sql
create table public.files (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  type text not null check (type in ('video','photo','audio')),
  purpose text not null,
  date date not null,
  size_kb bigint not null default 0,
  storage_path text not null,
  public_url text not null,
  created_at timestamptz default now()
);

alter table public.files enable row level security;
create policy "public access" on public.files for all using (true) with check (true);
```

5. Go to **Settings → API** → copy your **Project URL** and **anon public key**

---

## Step 2 — Cloudflare R2 + Worker setup (~10 min)

### 2a. Create R2 bucket

1. Go to https://cloudflare.com → sign up (free) → log in
2. Left sidebar → **R2 Object Storage** → **Create bucket**
3. Name it `vault-media` → Create
4. Inside the bucket → **Settings** tab → **Public access** → **Allow access** → confirm
5. Copy the **Public bucket URL** e.g. `https://pub-xxxx.r2.dev` — save it

### 2b. Deploy the Worker

1. Install Node.js if needed: https://nodejs.org
2. Open Terminal in this project folder and run:

```bash
npm install -g wrangler
wrangler login
cd worker
wrangler secret put R2_PUBLIC_URL
# paste your Public bucket URL e.g. https://pub-xxxx.r2.dev
wrangler secret put ALLOWED_ORIGIN
# type: *   (update to your Vercel URL after Step 3)
wrangler deploy
```

3. Copy the Worker URL printed by Wrangler:
   `https://vault-worker.YOUR_SUBDOMAIN.workers.dev`

---

## Step 3 — Deploy frontend to Vercel (~5 min)

```bash
git init && git add . && git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/vault-media.git
git push -u origin main
```

1. Go to https://vercel.com → sign up with GitHub → **Add New → Project**
2. Import your repo → add these Environment Variables:

| Name | Value |
|------|-------|
| `VITE_SUPABASE_URL` | Your Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon key |
| `VITE_WORKER_URL` | Your Worker URL from Step 2b |

3. Click **Deploy** → you get a live URL e.g. `https://vault-media.vercel.app`

Then update the Worker's allowed origin:
```bash
cd worker
wrangler secret put ALLOWED_ORIGIN
# paste your Vercel URL
wrangler deploy
```

---

## Sharing access

Share the Vercel URL with your client. Works on any device, any browser.
Files sync live — an upload on one device appears instantly on all others.

---

## Free tier limits

| Service | Free limit |
|---------|-----------|
| Cloudflare R2 | 10 GB storage, 1M reads/month |
| Cloudflare Worker | 100,000 requests/day |
| Supabase | 500 MB DB, 2 GB bandwidth |
| Vercel | Unlimited (free for hobby projects) |

---

## Local development

```bash
cp .env.example .env.local   # fill in your keys
npm install
npm run dev                   # http://localhost:5173
```

---

Built with React · Vite · Supabase · Cloudflare R2 · Vercel
