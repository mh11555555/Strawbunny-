import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCouple } from '../lib/live'
import { enablePush, isInstalled, pushEnabled } from '../lib/push'
import { Back } from '../components/Icons'

export default function Settings({ onClose }: { onClose: () => void }) {
  const { me, partner, reloadProfiles } = useCouple()
  const [name, setName] = useState(me.name)
  const [code, setCode] = useState('')
  const [push, setPush] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    pushEnabled().then(setPush)
    supabase.from('couples').select('invite_code').single().then(({ data }) => setCode(data?.invite_code ?? ''))
  }, [])

  async function saveName() {
    if (!name.trim() || name === me.name) return
    await supabase.from('profiles').update({ name: name.trim() }).eq('id', me.id)
    reloadProfiles()
  }
  async function turnOnPush() {
    setMsg('')
    const err = await enablePush(me.id)
    if (err) setMsg(err); else { setPush(true); setMsg('Notifications are on for this phone.') }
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
          ) : push ? (
            <p>On for this phone.</p>
          ) : (
            <>
              <p>Get a ping when {partner?.name || 'your partner'} needs you, checks in or texts.</p>
              <button className="btn" onClick={turnOnPush}>Turn on notifications</button>
            </>
          )}
          {msg && <p className="muted">{msg}</p>}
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
