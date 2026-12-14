# Strawbunny

A small, private app for two: her check-ins, his answers, "I need you" pings,
busy/free times, moods, her cycle, daily and monthly goals, and a chat.

It is a web app you add to the iPhone Home Screen (no App Store needed).

- `src/` the app (React + TypeScript, built with Vite)
- `supabase/migrations/` the database and its privacy rules
- `supabase/functions/checkin` the AI check-in (Claude) that sorts her thoughts into notes
- `supabase/functions/notify` sends notifications to the partner's phone
- `.github/workflows/deploy.yml` publishes the app to GitHub Pages on every push

See [SETUP.md](SETUP.md) to get it running.
