import { useState } from 'react'
import { notifyPartner, supabase, type Aspect } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { clock } from '../lib/dates'

/** His side: her check-in, split into notes. He answers each one: I can / Not today, and why. */
export default function HerNotes() {
  const { me, partner } = useCouple()
  const her = partner?.name || 'her'
  const [aspects, reload] = useLive<Aspect>('aspects', me.couple_id, () =>
    supabase.from('aspects').select('*').order('created_at', { ascending: false }).limit(60))
  const [sending, setSending] = useState(false)
  const [sentAt, setSentAt] = useState('')

  // Group by check-in, newest first.
  const groups: Aspect[][] = []
  for (const a of aspects) {
    const g = groups.find((x) => x[0].checkin_id === a.checkin_id)
    if (g) g.push(a); else groups.push([a])
  }
  const [latest, ...older] = groups

  async function done() {
    setSending(true)
    notifyPartner(`${me.name || 'He'} answered your check-in 💌`, 'Tap to see what he can do today.', './?tab=us')
    setSending(false); setSentAt(new Date().toISOString())
  }

  if (!latest) return (
    <main className="scroll">
      <div className="card soft"><h2>No notes yet</h2><p>When {her} does her daily check-in, what's on her mind shows up here, sorted into little notes.</p></div>
    </main>
  )

  return (
    <main className="scroll">
      <div>
        <h1 className="h" style={{ fontSize: 22 }}>From {her}'s check-in</h1>
        <p className="muted">{clock(latest[0].created_at)} · answer each one so she knows what to expect today.</p>
      </div>
      {latest.map((a) => <NoteCard key={a.id} a={a} reload={reload} />)}
      <button className="btn" disabled={sending || latest.some((a) => !a.answer)} onClick={done}>
        {sentAt ? 'Sent to her' : latest.some((a) => !a.answer) ? 'Answer every note first' : `Send my answers to ${her}`}
      </button>

      {older.length > 0 && <h2 className="h" style={{ fontSize: 18, marginTop: 8 }}>Earlier</h2>}
      {older.slice(0, 6).map((g) => (
        <div key={g[0].checkin_id} className="card">
          <span className="muted">{new Date(g[0].created_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
          {g.map((a) => (
            <p key={a.id}><b className={a.answer === 'yes' ? 'k-free' : a.answer === 'no' ? 'k-busy' : 'k-maybe'}>{a.answer === 'yes' ? 'Yes' : a.answer === 'no' ? 'No' : '–'}</b> · {a.text}</p>
          ))}
        </div>
      ))}
    </main>
  )
}

function NoteCard({ a, reload }: { a: Aspect; reload: () => void }) {
  const [reason, setReason] = useState(a.reason ?? '')
  async function answer(v: 'yes' | 'no') {
    await supabase.from('aspects').update({ answer: v, answered_at: new Date().toISOString() }).eq('id', a.id)
    reload()
  }
  async function saveReason() {
    if (reason === (a.reason ?? '')) return
    await supabase.from('aspects').update({ reason: reason.trim() }).eq('id', a.id)
    reload()
  }
  return (
    <div className="card">
      <span className="tag">{a.kind}</span>
      <p style={{ fontWeight: 700, fontSize: 16 }}>{a.text}</p>
      <div className="row">
        <button className={`pill grow ${a.answer === 'yes' ? 'yes' : ''}`} onClick={() => answer('yes')}>I can</button>
        <button className={`pill grow ${a.answer === 'no' ? 'on' : ''}`} onClick={() => answer('no')}>Not today</button>
      </div>
      {a.answer && (
        <label className="field">{a.answer === 'yes' ? 'When / how' : 'Why, and when instead?'}
          <input className="input" value={reason} maxLength={140} onChange={(e) => setReason(e.target.value)} onBlur={saveReason}
            placeholder={a.answer === 'yes' ? 'e.g. I’ll bring it at 3:30' : 'e.g. working late, Saturday?'} />
        </label>
      )}
    </div>
  )
}
