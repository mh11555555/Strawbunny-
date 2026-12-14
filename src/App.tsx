import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase, type Profile, type Role } from './lib/supabase'
import { CoupleCtx } from './lib/live'
import { registerSW } from './lib/push'
import { Bunny, Kitty } from './components/Icons'
import Home from './Home'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [me, setMe] = useState<Profile | null | undefined>(undefined)
  const [partner, setPartner] = useState<Profile | null>(null)

  useEffect(() => {
    registerSW()
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  const reloadProfiles = useCallback(async () => {
    if (!uid) { setMe(null); return }
    const { data } = await supabase.from('profiles').select('*')
    const rows = (data ?? []) as Profile[]
    setMe(rows.find((p) => p.id === uid) ?? null)
    setPartner(rows.find((p) => p.id !== uid) ?? null)
  }, [uid])

  useEffect(() => { if (session !== undefined) reloadProfiles() }, [session, reloadProfiles])

  // Keep both profiles live (status, mood, cycle sharing…).
  const coupleId = me?.couple_id
  useEffect(() => {
    if (!coupleId) return
    const ch = supabase.channel(`profiles-${coupleId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `couple_id=eq.${coupleId}` }, reloadProfiles)
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && reloadProfiles()
    document.addEventListener('visibilitychange', onVisible)
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVisible) }
  }, [coupleId, reloadProfiles])

  if (!configured) return <NotSetUp />
  if (session === undefined || (session && me === undefined)) return <Loading />
  if (!session) return <SignIn />
  if (!me?.couple_id) return <Pair onDone={reloadProfiles} />
  return (
    <CoupleCtx.Provider value={{ me, partner, reloadProfiles }}>
      <Home />
    </CoupleCtx.Provider>
  )
}

function Loading() {
  return <div className="center"><div className="mascot pop"><Bunny size={72} /></div></div>
}

function NotSetUp() {
  return (
    <div className="center">
      <div className="mascot"><Bunny size={72} /></div>
      <h1 className="h brand" style={{ textAlign: 'center' }}>Almost ready</h1>
      <p className="muted" style={{ textAlign: 'center' }}>This copy of Strawbunny isn't connected to its database yet. Follow SETUP.md to finish.</p>
    </div>
  )
}

function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('up')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr('')
    const { error } = mode === 'up'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setErr(error.message)
  }

  return (
    <form className="center" onSubmit={submit}>
      <div className="mascot pop" style={{ gap: 4 }}><Bunny size={76} /><Kitty size={64} /></div>
      <div style={{ textAlign: 'center' }}>
        <h1 className="h" style={{ fontSize: 34 }}>Strawbunny</h1>
        <p className="muted">Our little place</p>
      </div>
      <div className="seg" role="tablist">
        <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>I'm new</button>
        <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Sign in</button>
      </div>
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field">Password<input className="input" type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {err && <div className="error">{err}</div>}
      <button className="btn" disabled={busy}>{busy ? '…' : mode === 'up' ? 'Create my account' : 'Sign in'}</button>
    </form>
  )
}

function Pair({ onDone }: { onDone: () => void }) {
  const [role, setRole] = useState<Role | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [made, setMade] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function create() {
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('create_couple', { p_name: name.trim(), p_role: role })
    setBusy(false)
    if (error) setErr(error.message); else setMade(data as string)
  }
  async function join() {
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('join_couple', { p_code: code, p_name: name.trim(), p_role: role })
    setBusy(false)
    if (error) setErr(error.message); else onDone()
  }

  if (made) return (
    <div className="center">
      <div className="mascot pop"><Kitty size={72} /></div>
      <h1 className="h" style={{ fontSize: 26, textAlign: 'center' }}>Your couple code</h1>
      <div className="card" style={{ alignItems: 'center' }}>
        <p className="h" style={{ fontSize: 40, letterSpacing: 6, color: 'var(--pink)' }}>{made}</p>
        <p className="muted" style={{ textAlign: 'center' }}>On the other phone: create an account, then choose "Join with a code" and type this.</p>
      </div>
      <button className="btn" onClick={onDone}>Continue</button>
    </div>
  )

  return (
    <div className="center">
      <h1 className="h" style={{ fontSize: 26, textAlign: 'center' }}>Who's this phone for?</h1>
      <div className="row">
        <button className={`pill grow ${role === 'her' ? 'on' : ''}`} style={{ minHeight: 96, borderRadius: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }} onClick={() => setRole('her')}><Bunny size={44} />Her</button>
        <button className={`pill grow ${role === 'him' ? 'on' : ''}`} style={{ minHeight: 96, borderRadius: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }} onClick={() => setRole('him')}><Kitty size={44} />Him</button>
      </div>
      <label className="field">Your name or nickname<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} /></label>
      {err && <div className="error">{err}</div>}
      <button className="btn" disabled={!role || !name.trim() || busy} onClick={create}>Start our space</button>
      <p className="muted" style={{ textAlign: 'center' }}>or, if the other phone already started it</p>
      <div className="row">
        <input className="input grow" placeholder="Couple code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} aria-label="Couple code" />
        <button className="btn ghost" disabled={!role || !name.trim() || code.length < 6 || busy} onClick={join}>Join</button>
      </div>
    </div>
  )
}
