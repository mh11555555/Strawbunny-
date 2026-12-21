// Sets up the Supabase project. Run by the GitHub deploy, safe to run again and again.
// Needs: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF. Optional: ANTHROPIC_API_KEY.
// Writes the project's public URL and anon key to GITHUB_OUTPUT for the app build.
import { readFileSync, readdirSync, appendFileSync } from 'node:fs'
import * as webpushModule from 'web-push'
const webpush = webpushModule.default ?? webpushModule

const { SUPABASE_PROJECT_REF: ref, ANTHROPIC_API_KEY: anthropicKey, GITHUB_OUTPUT } = process.env
const token = (process.env.SUPABASE_ACCESS_TOKEN ?? '').trim().replace(/^Bearer\s+/i, '')
if (token && !token.startsWith('sbp_')) console.log('::warning::SUPABASE_ACCESS_TOKEN does not look like a Supabase access token (those start with sbp_).')
if (!token) {
  console.log('::error::Add a repository secret named SUPABASE_ACCESS_TOKEN (Settings > Secrets and variables > Actions). See SETUP.md.')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function call(method, path, body) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { res, text: await res.text() }
}
async function api(method, path, body) {
  let { res, text } = await call(method, path, body)
  // The database can refuse connections for a few minutes while it wakes up: wait and try again.
  for (let i = 0; i < 12 && !res.ok && /ECONNREFUSED|ETIMEDOUT|connect|starting up|not ready/i.test(text); i++) {
    console.log(`Database is not answering yet, trying again in 20s (${text.replace(/\s+/g, ' ').slice(0, 120)})`)
    await sleep(20000)
    ;({ res, text } = await call(method, path, body))
  }
  if (!res.ok && /ECONNREFUSED|connect/i.test(text)) {
    // Say which parts of the project are up, to tell a Supabase outage from a problem on our side.
    const h = await call('GET', '/health?services=db,db_postgres_user,pooler,rest,auth,realtime')
    console.log(`::warning::Supabase health: ${h.text.replace(/\s+/g, ' ').slice(0, 900)}`)
  }
  if (!res.ok) {
    console.log(`::error::${method} ${path.split('?')[0]} failed (${res.status}): ${text.replace(/\s+/g, ' ').slice(0, 400)}`)
    process.exit(1)
  }
  return text ? JSON.parse(text) : null
}
const sql = (query) => api('POST', '/database/query', { query })

/** Free Supabase projects pause after about a week without use. Wake it up if so. */
async function wakeUp() {
  for (let i = 0; i < 40; i++) {
    const { res, text } = await call('GET', '')
    const status = res.ok ? JSON.parse(text).status : `error ${res.status}`
    if (status === 'ACTIVE_HEALTHY') { if (i) console.log('Project: awake'); return }
    if (i === 0) console.log(`Project status: ${status}`)
    if (status === 'INACTIVE' || status === 'PAUSED') {
      console.log('::warning::The Supabase project was paused (free projects pause after ~7 days unused). Waking it up now.')
      await call('POST', '/restore')
    }
    await sleep(15000)
  }
  console.log('::warning::The Supabase project is still not reporting healthy; trying anyway.')
}

async function appEnv() {
  const keys = await api('GET', '/api-keys?reveal=false')
  const anon = keys.find((k) => k.name === 'anon')?.api_key || keys.find((k) => k.type === 'publishable')?.api_key
  if (!anon) throw new Error('Could not find the anon / publishable key')
  return { url: `https://${ref}.supabase.co`, anon }
}

async function main() {
  if (process.argv.includes('--app-env')) {
    const { url, anon } = await appEnv()
    appendFileSync(process.env.GITHUB_ENV, `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=${anon}\n`)
    console.log('App settings: ready')
    return
  }
  await wakeUp()
  // 1. Database: apply each file in supabase/migrations once, in order.
  await sql(`create table if not exists public._migrations (name text primary key, applied_at timestamptz default now());
    alter table public._migrations enable row level security;`)
  let done = new Set((await sql('select name from public._migrations')).map((r) => r.name))
  const [{ old }] = await sql("select to_regclass('public.couples') is not null as old")
  if (!done.size && old) { // set up before this list existed
    await sql("insert into public._migrations (name) values ('001_init.sql')")
    done = new Set(['001_init.sql'])
  }
  for (const file of readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue
    await sql(readFileSync(`supabase/migrations/${file}`, 'utf8') + `\ninsert into public._migrations (name) values ('${file}');`)
    console.log(`Database: applied ${file}`)
  }
  console.log('Database: up to date')

  // 2. Logins: no confirmation email needed, so you can sign in right away.
  await api('PATCH', '/config/auth', { mailer_autoconfirm: true })
  console.log('Logins: email confirmation turned off')

  // 3. Server secrets.
  const existing = new Set((await api('GET', '/secrets')).map((s) => s.name))
  const secrets = []
  // Optional, for a future AI check-in (supabase/functions/checkin). The app works without it.
  if (anthropicKey) secrets.push({ name: 'ANTHROPIC_API_KEY', value: anthropicKey })
  if (!existing.has('VAPID_PRIVATE_KEY') || !existing.has('VAPID_PUBLIC_KEY')) {
    const v = webpush.generateVAPIDKeys()
    secrets.push({ name: 'VAPID_PUBLIC_KEY', value: v.publicKey }, { name: 'VAPID_PRIVATE_KEY', value: v.privateKey })
    console.log('Notifications: created notification keys')
  }
  if (secrets.length) await api('POST', '/secrets', secrets)
  console.log(`Secrets: ${secrets.length ? 'updated ' + secrets.map((s) => s.name).join(', ') : 'nothing to change'}`)

}

main().catch((e) => {
  console.log(`::error::Setup failed: ${String(e?.stack ?? e).replace(/\s+/g, ' ').slice(0, 600)}`)
  process.exit(1)
})
