# Setting up Strawbunny

You need three free accounts. Everything else can be done for you.

## 1. Supabase (database, logins, live updates)
1. Sign up at supabase.com and create a project (any name, e.g. `strawbunny`; pick the region closest to you; save the database password somewhere).
2. **Project Settings → API**: copy the **Project URL** and the **anon public** key. These two are safe to share.
3. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email" (so you two can sign in right away).
4. (So Claude can finish setup for you) **Account → Access Tokens**: create a token.

## 2. Anthropic (the AI check-in)
1. Sign up at console.anthropic.com, add a little credit (about $5 lasts a long time for two people).
2. Create an API key.
3. In Supabase: **Edge Functions → Secrets**, add `ANTHROPIC_API_KEY` with that key.
   (Put it only there, never in the code or in a chat.)

## 3. GitHub (hosting)
1. Push this folder to a GitHub repository.
2. **Settings → Pages → Source: GitHub Actions**.
3. Every push to `main` publishes the app at `https://<username>.github.io/<repo>/`.

## What gets run on Supabase (done by Claude with your access token, or by you)
- `supabase/migrations/001_init.sql` in the SQL Editor (creates tables and privacy rules).
- Deploy the two functions: `npx supabase functions deploy checkin notify --project-ref <ref>`
- Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (for notifications; make with `npx web-push generate-vapid-keys`).
- `.env.production` in this repo holds `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` (all public values).

## On each iPhone
1. Open the app link in **Safari**.
2. Share button → **Add to Home Screen**, then open Strawbunny from the Home Screen.
3. Create your account. The first person taps **Start our space** and gets a 6-letter code; the second person taps **Join** with that code.
4. Settings (gear) → **Turn on notifications**.
