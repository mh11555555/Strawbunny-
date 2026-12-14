# Setting up Strawbunny

All keys live in GitHub's secret storage. On every push, the GitHub deploy sets up
Supabase (database, privacy rules, server functions, notification keys) and
publishes the app to https://mh11555555.github.io/Strawbunny-/

## Keys to add (GitHub > repository > Settings > Secrets and variables > Actions > New repository secret)

| Name | Where to get it |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com > profile picture > Account preferences > Access Tokens > Generate new token |
| `ANTHROPIC_API_KEY` (optional, later) | Only for a future AI check-in. The app is fully free without it. |

Then: GitHub > Actions > Deploy > Run workflow (or push any change).

The Supabase project used is set at the top of `.github/workflows/deploy.yml`
(`SUPABASE_PROJECT_REF`).

## On each iPhone
1. Open the app link in **Safari**.
2. Share button > **Add to Home Screen**, then open Strawbunny from the Home Screen.
3. Create your account. The first person taps **Start our space** and gets a 6-letter code; the second person joins with that code.
4. Settings (gear) > **Turn on notifications**.
