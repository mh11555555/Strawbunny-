import { useState } from 'react'
import { notifyPartner, supabase, type Aspect, type Attention, type DayBlock, type PeriodStart, type Profile, type Status } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { clock, cycleInfo, hm, today } from '../lib/dates'
import { Heart, Plus, X } from '../components/Icons'
import type { Tab } from '../Home'

const TIMES = ['Right now', 'This morning', 'At lunch', 'This afternoon', 'This evening', 'Tonight']
export const MOODS = ['Happy', 'Moody', 'Calm', 'Loved', 'Excited', 'Silly', 'Tired', 'Sleepy', 'Hungry', 'Stressed', 'Sad', 'Clingy', 'Bored', 'Anxious']
const MAX_MOODS = 5
const STATUS_LABEL: Record<Status, string> = { free: 'Free', busy: 'Busy', maybe: 'Maybe busy' }

export default function Us({ go }: { go: (t: Tab) => void }) {
  const { me, partner } = useCouple()
  const cid = me.couple_id!
  const day = today()
  const [calls, reloadCalls] = useLive<Attention>('attention', cid, () =>
    supabase.from('attention').select('*').eq('day', day).order('created_at', { ascending: false }))
  const [blocks, reloadBlocks] = useLive<DayBlock>('day_blocks', cid, () =>
    supabase.from('day_blocks').select('*').eq('day', day).order('start_time'))

  const incoming = calls.filter((c) => c.user_id !== me.id && !c.acked)
  const partnerName = partner?.name || (me.role === 'her' ? 'him' : 'her')

  async function ack(c: Attention) {
    await supabase.from('attention').update({ acked: true }).eq('id', c.id)
    reloadCalls()
    notifyPartner(`${me.name || 'Your love'} is on it 💕`, `They saw you need them ${c.time_label.toLowerCase()}.`)
  }

  return (
    <main className="scroll">
      {incoming.map((c) => (
        <div key={c.id} className="banner pop">
          <Heart size={28} />
          <div className="grow">
            <b style={{ fontSize: 16 }}>{partnerName} needs you {c.time_label.toLowerCase()}</b>
            <div style={{ fontSize: 13 }}>{c.note ? `"${c.note}" · ` : ''}sent {clock(c.created_at)}</div>
          </div>
          <button className="btn small" onClick={() => ack(c)}>On it</button>
        </div>
      ))}

      {partner ? <PartnerCard p={partner} blocks={blocks.filter((b) => b.user_id === partner.id)} /> : (
        <div className="card soft"><p>Waiting for your partner to join. Find your couple code in Settings.</p></div>
      )}

      {me.role === 'her' ? <HisAnswers go={go} /> : <NotesShortcut go={go} />}

      <NeedYou sent={calls.filter((c) => c.user_id === me.id)} partnerName={partnerName} reload={reloadCalls} />
      <MyDay me={me} blocks={blocks.filter((b) => b.user_id === me.id)} reload={reloadBlocks} />
      <MyMood me={me} />
    </main>
  )
}

function PartnerCard({ p, blocks }: { p: Profile; blocks: DayBlock[] }) {
  const [starts] = useLive<PeriodStart>('period_starts', p.couple_id, () =>
    supabase.from('period_starts').select('*').eq('user_id', p.id).order('start_date'), [p.id, p.share_cycle])
  const cyc = p.role === 'her' && p.share_cycle ? cycleInfo(starts.map((s) => s.start_date), p.cycle_length, p.period_length) : null
  const moods = p.moods?.length ? p.moods : [p.mood].filter(Boolean)
  const mood = moods.join(', ')
  const focusing = p.focus_until && p.focus_until > new Date().toISOString()

  return (
    <div className="card">
      <div className="between"><h2>{p.name} right now</h2><span className="muted">updated {clock(p.updated_at)}</span></div>
      <div className="stats">
        <div className="stat"><span className="tag">Now</span><span className={`k-${p.status}`}>{STATUS_LABEL[p.status]}</span></div>
        <div className="stat"><span className="tag">Mood</span><span>{mood || '–'}</span></div>
        {cyc ? <div className="stat"><span className="tag">Cycle</span><span>Day {cyc.day}, {cyc.phase.toLowerCase()}</span></div>
          : <div className="stat"><span className="tag">Plans</span><span>{blocks.length ? `${blocks.length} today` : 'None set'}</span></div>}
      </div>
      {focusing && <p className="notice" style={{ textAlign: 'left' }}>🎀 Focusing until {clock(p.focus_until!)}{p.focus_label ? ` · ${p.focus_label}` : ''}</p>}
      {p.status_note && <p>"{p.status_note}"</p>}
      {p.feelings?.length > 0 && <p className="muted">Feeling: {p.feelings.join(', ')}</p>}
      {blocks.map((b) => (
        <div key={b.id} className="slot"><span>{hm(b.start_time)} – {hm(b.end_time)}</span><b className={`k-${b.kind}`}>{STATUS_LABEL[b.kind]}{b.note ? ` · ${b.note}` : ''}</b></div>
      ))}
      {cyc && <p className="muted"><b style={{ color: 'var(--pink-dark)' }}>Tip:</b> {cyc.tipForHim}</p>}
    </div>
  )
}

function NeedYou({ sent, partnerName, reload }: { sent: Attention[]; partnerName: string; reload: () => void }) {
  const { me } = useCouple()
  const [time, setTime] = useState(TIMES[4])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function remove(id: string) { await supabase.from('attention').delete().eq('id', id); reload() }
  async function send() {
    setBusy(true)
    await supabase.from('attention').insert({ couple_id: me.couple_id, user_id: me.id, time_label: time, note: note.trim() })
    setBusy(false); setNote(''); reload()
    notifyPartner(`${me.name || 'Your love'} needs you ${time.toLowerCase()} 💗`, note.trim() || 'Tap to say you\'re on it.')
  }

  return (
    <div className="card">
      <h2>I need you today</h2>
      <p className="muted">Pick a time and {partnerName} gets a little ping.</p>
      <div className="wrap">{TIMES.map((t) => <button key={t} className={`pill ${time === t ? 'on' : ''}`} onClick={() => setTime(t)}>{t}</button>)}</div>
      <input className="input" placeholder="Add a note (optional)" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
      <button className="btn" disabled={busy} onClick={send}>Send to {partnerName}</button>
      {sent.map((c) => (
        <div key={c.id} className="slot">
          <span>{c.time_label}{c.note ? <span className="muted"> · {c.note}</span> : null}</span>
          <span className="row"><b className={c.acked ? 'k-free' : 'k-maybe'}>{c.acked ? `${partnerName} is on it` : 'Sent'}</b>
            <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Delete ${c.time_label}`} onClick={() => remove(c.id)}><X /></button></span>
        </div>
      ))}
    </div>
  )
}

function MyDay({ me, blocks, reload }: { me: Profile; blocks: DayBlock[]; reload: () => void }) {
  const { reloadProfiles } = useCouple()
  const [note, setNote] = useState(me.status_note ?? '')
  const [adding, setAdding] = useState(false)
  const [from, setFrom] = useState('09:00')
  const [to, setTo] = useState('15:00')
  const [kind, setKind] = useState<Status>('busy')
  const [what, setWhat] = useState('')

  async function setStatus(status: Status) {
    await supabase.from('profiles').update({ status, updated_at: new Date().toISOString() }).eq('id', me.id)
    reloadProfiles()
  }
  async function saveNote() {
    if (note === (me.status_note ?? '')) return
    await supabase.from('profiles').update({ status_note: note.trim(), updated_at: new Date().toISOString() }).eq('id', me.id)
    reloadProfiles()
  }
  async function add() {
    if (to <= from) return
    await supabase.from('day_blocks').insert({ couple_id: me.couple_id, user_id: me.id, day: today(), start_time: from, end_time: to, kind, note: what.trim() })
    setWhat(''); setAdding(false); reload()
  }
  async function remove(id: string) { await supabase.from('day_blocks').delete().eq('id', id); reload() }

  return (
    <div className="card">
      <h2>My day</h2>
      <div className="row">{(['free', 'busy', 'maybe'] as Status[]).map((s) => (
        <button key={s} className={`pill grow ${me.status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
      ))}</div>
      <input className="input" placeholder="What are you up to? (optional)" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} aria-label="What are you up to" />
      {blocks.map((b) => (
        <div key={b.id} className="slot">
          <span>{hm(b.start_time)} – {hm(b.end_time)}</span>
          <span className="row"><b className={`k-${b.kind}`}>{STATUS_LABEL[b.kind]}{b.note ? ` · ${b.note}` : ''}</b>
            <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label="Remove" onClick={() => remove(b.id)}><X /></button></span>
        </div>
      ))}
      {adding ? (
        <div className="card soft" style={{ padding: 12 }}>
          <div className="row">
            <label className="field grow">From<input className="input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="field grow">To<input className="input" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <div className="row">{(['busy', 'maybe', 'free'] as Status[]).map((s) => (
            <button key={s} className={`pill grow ${kind === s ? 'on' : ''}`} onClick={() => setKind(s)}>{STATUS_LABEL[s]}</button>
          ))}</div>
          <input className="input" placeholder="What? e.g. class, work, gym" value={what} maxLength={40} onChange={(e) => setWhat(e.target.value)} aria-label="What" />
          <div className="row"><button className="btn grow" onClick={add} disabled={to <= from}>Add</button><button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button></div>
        </div>
      ) : (
        <button className="btn ghost small" onClick={() => setAdding(true)} style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}><Plus /> Add a time block</button>
      )}
    </div>
  )
}

function MyMood({ me }: { me: Profile }) {
  const { reloadProfiles } = useCouple()
  const picked = me.moods ?? []
  const full = picked.length >= MAX_MOODS
  async function save(moods: string[]) {
    await supabase.from('profiles').update({ moods, mood: moods[0] ?? '', updated_at: new Date().toISOString() }).eq('id', me.id)
    reloadProfiles()
  }
  const toggle = (m: string) => picked.includes(m) ? save(picked.filter((x) => x !== m)) : !full && save([...picked, m])
  return (
    <div className="card">
      <div className="between"><h2>How I feel</h2><span className="tag">{picked.length} of {MAX_MOODS}</span></div>
      <p className="muted">{full ? 'That\'s 5! Tap one to swap it out.' : 'Pick up to 5.'}</p>
      <div className="wrap">{MOODS.map((m) => {
        const on = picked.includes(m)
        return <button key={m} className={`pill ${on ? 'on' : ''}`} aria-pressed={on} disabled={!on && full} style={!on && full ? { opacity: .45 } : undefined} onClick={() => toggle(m)}>{m}</button>
      })}</div>
      {picked.length > 0 && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => save([])}>Clear</button>}
    </div>
  )
}

/** Her side: what he answered to her latest check-in. */
function HisAnswers({ go }: { go: (t: Tab) => void }) {
  const { me, partner } = useCouple()
  const [aspects] = useLive<Aspect>('aspects', me.couple_id, () =>
    supabase.from('aspects').select('*').order('created_at', { ascending: false }).limit(12))
  const latest = aspects.length ? aspects.filter((a) => a.checkin_id === aspects[0].checkin_id) : []
  const answered = latest.filter((a) => a.answer)
  const him = partner?.name || 'He'

  if (!latest.length) return (
    <button className="card soft" style={{ textAlign: 'left' }} onClick={() => go('checkin')}>
      <h2>Today's check-in</h2>
      <p>Tell me what's in your head and I'll pass it to {partner?.name || 'him'} gently.</p>
    </button>
  )
  return (
    <div className="card soft">
      <h2>{answered.length === latest.length ? `${him} answered your check-in` : answered.length ? `${him}'s answers so far` : `${him} hasn't answered yet`}</h2>
      {latest.map((a) => (
        <p key={a.id}>
          {a.answer === 'yes' && <b className="k-free">Yes: </b>}
          {a.answer === 'no' && <b className="k-busy">Not today: </b>}
          {!a.answer && <b className="k-maybe">Waiting: </b>}
          {a.text}{a.reason ? <span className="muted"> · {a.reason}</span> : null}
        </p>
      ))}
    </div>
  )
}

function NotesShortcut({ go }: { go: (t: Tab) => void }) {
  const { me, partner } = useCouple()
  const [open] = useLive<Aspect>('aspects', me.couple_id, () => supabase.from('aspects').select('id').is('answer', null))
  if (!open.length) return null
  return (
    <button className="card soft" style={{ textAlign: 'left' }} onClick={() => go('notes')}>
      <h2>{open.length} new note{open.length > 1 ? 's' : ''} from {partner?.name || 'her'}</h2>
      <p>Tap to see what she needs today and answer.</p>
    </button>
  )
}
