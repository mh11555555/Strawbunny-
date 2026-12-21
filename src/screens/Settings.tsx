import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCouple } from '../lib/live'
import { enablePush, isInstalled, pushEnabled, pushSupported, sendTest } from '../lib/push'
import { getTheme, setTheme } from '../lib/theme'
import Switch from '../components/Switch'
import { Back } from '../components/Icons'

export default function Settings({ onClose }: { onClose: () => void }) {
  const { me, partner, reloadProfiles } = useCouple()
  const [name, setName] = useState(me.name)
  const [code, setCode] = useState('')
  const [push, setPush] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useState(getTheme() === 'dark')
  const [partnerPhones, setPartnerPhones] = useState<number | null>(null)

  useEffect(() => {
    pushEnabled().then(setPush)
    supabase.from('couples').select('invite_code').single().then(({ data }) => setCode(data?.invite_code ?? ''))
  }, [])
  useEffect(() => {
    if (partner) supabase.rpc('push_subs_for', { target: partner.id }).then(({ data }) => setPartnerPhones(data ? (data as unknown[]).length : null))
  }, [partner])

  async function saveName() {
    if (!name.trim() || name === me.name) return
    await supabase.from('profiles').update({ name: name.trim() }).eq('id', me.id)
    reloadProfiles()
  }
  async function turnOnPush(fresh = false) {
    setMsg(''); setBusy(true)
    try {
      const err = await enablePush(me.id, fresh)
      if (err) setMsg(err)
      else { setPush(true); setMsg(fresh ? 'Reconnected. Now tap "Send me a test".' : 'Notifications are on for this phone. Tap "Send me a test" to check.') }
    } catch (e) {
      setMsg(`Something went wrong: ${(e as Error).message}`)
    }
    setBusy(false)
  }
  async function test() {
    setMsg('Sending…'); setBusy(true)
    setMsg(await sendTest()); setBusy(false)
  }

  return (
    <div className="app">
      <header className="top">
        <button className="icon-btn" aria-label="Back" onClick={onClose}><Back /></button>
        <div className="title"><p className="h brand">Settings</p></div>
      </header>
      <main className="scroll">
        <div className="card">
          <h2>Notifications</h2>
          {!isInstalled() ? (
            <p>To get notifications on iPhone, first add Strawbunny to your Home Screen: tap the Share button in Safari, then <b>Add to Home Screen</b>, and open it from there.</p>
          ) : !pushSupported() ? (
            <p>This phone can't get web notifications. On iPhone you need iOS 16.4 or newer.</p>
          ) : (
            <>
              <p>{push ? <><b className="k-free">On for this phone.</b> If pings don't arrive, tap "Send me a test".</> : `Get a ping when ${partner?.name || 'your partner'} needs you, checks in or texts.`}</p>
              {!push && <button className="btn" disabled={busy} onClick={() => turnOnPush()}>Turn on notifications</button>}
              {push && <button className="btn" disabled={busy} onClick={test}>Send me a test</button>}
              {push && <button className="btn ghost small" disabled={busy} onClick={() => turnOnPush(true)}>Reconnect this phone</button>}
            </>
          )}
          {msg && <p className="notice" style={{ textAlign: 'left' }}>{msg}</p>}
          {partner && partnerPhones !== null && (
            <p className="muted">{partnerPhones
              ? <><b className="k-free">{partner.name}'s phone: notifications on ✓</b></>
              : <><b className="k-busy">{partner.name}'s phone: notifications not on yet.</b> {partner.name} needs to open Strawbunny from the Home Screen, go to Settings and tap "Turn on notifications".</>}</p>
          )}
        </div>

        <div className="card">
          <div className="between" style={{ alignItems: 'center' }}>
            <span><b>Dark mode</b><br /><span className="muted">Black and dark pink, easier on the eyes 🎀</span></span>
            <Switch on={dark} label="Dark mode" onChange={(on) => { setDark(on); setTheme(on ? 'dark' : 'light') }} />
          </div>
        </div>

        <div className="card">
          <h2>Me</h2>
          <label className="field">Name<input className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onBlur={saveName} /></label>
        </div>

        <div className="card">
          <h2>Us</h2>
          {partner ? <p>Connected with <b>{partner.name}</b>.</p> : <p>Not connected yet. On the other phone, choose "Join with a code" and enter:</p>}
          {code && <p className="h" style={{ fontSize: 28, letterSpacing: 5, color: 'var(--pink)' }}>{code}</p>}
        </div>

        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </main>
    </div>
  )
}
