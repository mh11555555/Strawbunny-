import { useEffect, useState } from 'react'
import { notifyPartner, supabase, type Plan } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { addDays, addMonths, hm, monthStart, parseYmd, prettyMonth, shortDay, today, ymd } from '../lib/dates'
import { Back, Plus, X } from '../components/Icons'

export const DATE_IDEAS = [
  'Strawberry picnic 🍓', 'Bake cookies together 🍪', 'Movie night + blanket fort 🎬', 'Cat café 🐱', 'Flower market walk 💐',
  'Try a new dessert place 🍰', 'Sunset walk 🌅', 'Cook our favorite pasta 🍝', 'Karaoke night 🎤', 'Paint & snacks at home 🎨',
  'Aquarium date 🐠', 'Arcade or bowling 🎳', 'Bunny / petting farm 🐰', 'Sushi date 🍣', 'Make a photo scrapbook 📸',
  'Stargazing with hot cocoa 🌙', 'Breakfast date 🥞', 'Thrift shopping 🛍️', 'Board games night 🎲', 'Build a pillow fort & read 📚',
  'Bubble tea walk 🧋', 'Pottery class 🏺', 'Ice skating ⛸️', 'Pick roses for each other 🌹',
]

/** Shared calendar for dates (and study sessions), with ideas of what to do. */
export default function Dates() {
  const { me } = useCouple()
  const [month, setMonth] = useState(monthStart())
  const [day, setDay] = useState(today())
  const [adding, setAdding] = useState(false)
  const first = month
  const last = addDays(addMonths(month, 1), -1)
  const [plans, reload] = useLive<Plan>('plans', me.couple_id, () =>
    supabase.from('plans').select('*').gte('day', addDays(first, -7)).lte('day', addDays(last, 14))
      .order('day').order('start_time', { nullsFirst: true }), [first])
  const [upcoming, reloadUpcoming] = useLive<Plan>('plans', me.couple_id, () =>
    supabase.from('plans').select('*').eq('kind', 'date').gte('day', today()).order('day').order('start_time', { nullsFirst: true }).limit(5))

  const onDay = plans.filter((p) => p.day === day)
  const refresh = () => { reload(); reloadUpcoming() }

  return (
    <main className="scroll">
      <div className="card">
        <div className="between" style={{ alignItems: 'center' }}>
          <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><Back /></button>
          <h2>{prettyMonth(month)}</h2>
          <button className="icon-btn" aria-label="Next month" style={{ transform: 'scaleX(-1)' }} onClick={() => setMonth(addMonths(month, 1))}><Back /></button>
        </div>
        <MonthGrid month={month} plans={plans} selected={day} onPick={(d) => { setDay(d); setAdding(false) }} />
        <p className="muted" style={{ textAlign: 'center' }}><span style={{ color: 'var(--pink)' }}>●</span> date &nbsp; <span style={{ color: 'var(--green)' }}>●</span> study</p>
      </div>

      <div className="card">
        <div className="between"><h2>{day === today() ? 'Today' : shortDay(day)}</h2></div>
        {onDay.map((p) => <PlanRow key={p.id} p={p} reload={refresh} />)}
        {!onDay.length && !adding && <p className="muted">Nothing planned yet.</p>}
        {adding ? <PlanForm kind="date" day={day} onDone={() => { setAdding(false); refresh() }} />
          : <button className="btn ghost small" onClick={() => setAdding(true)} style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}><Plus /> Plan a date</button>}
      </div>

      {upcoming.length > 0 && (
        <div className="card">
          <h2>Coming up</h2>
          {upcoming.map((p) => (
            <button key={p.id} className="slot" style={{ border: 0, textAlign: 'left', width: '100%' }} onClick={() => { setDay(p.day); setMonth(monthStart(parseYmd(p.day))) }}>
              <span className="grow">{p.title}</span>
              <b className="k-busy">{p.day === today() ? 'Today' : shortDay(p.day)}{p.start_time ? `, ${hm(p.start_time)}` : ''}</b>
            </button>
          ))}
        </div>
      )}

      <Ideas onPick={(idea) => { setAdding(true); sessionStorage.setItem('sb-idea', idea); window.dispatchEvent(new Event('sb-idea')) }} />
    </main>
  )
}

function MonthGrid({ month, plans, selected, onPick }: { month: string; plans: Plan[]; selected: string; onPick: (d: string) => void }) {
  const start = parseYmd(month)
  const lead = start.getDay() // Sunday first
  const cells = Array.from({ length: 42 }, (_, i) => ymd(new Date(start.getFullYear(), start.getMonth(), 1 - lead + i)))
  const rows = cells.slice(35).every((d) => d.slice(0, 7) !== month.slice(0, 7)) ? cells.slice(0, 35) : cells
  return (
    <div className="cal" role="grid">
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => <span key={i} className="wd">{w}</span>)}
      {rows.map((d) => {
        const mine = plans.filter((p) => p.day === d)
        const cls = [d === selected && 'sel', d === today() && 'today', d.slice(0, 7) !== month.slice(0, 7) && 'out'].filter(Boolean).join(' ')
        return (
          <button key={d} className={cls} onClick={() => onPick(d)} aria-label={`${shortDay(d)}${mine.length ? `, ${mine.length} planned` : ''}`}>
            {Number(d.slice(8))}
            <span className="marks">{mine.slice(0, 3).map((p) => <i key={p.id} className={p.kind} />)}</span>
          </button>
        )
      })}
    </div>
  )
}

export function PlanRow({ p, reload }: { p: Plan; reload: () => void }) {
  const { me, partner } = useCouple()
  const mine = p.user_id === me.id
  const other = mine ? partner?.name || 'your partner' : 'you'
  async function join() {
    await supabase.from('plans').update({ joined: !p.joined }).eq('id', p.id)
    reload()
    if (!p.joined) notifyPartner(`${me.name || 'Your love'} is in! 💕`, `${p.title} · ${shortDay(p.day)}${p.start_time ? ` ${hm(p.start_time)}` : ''}`, `./?tab=${p.kind === 'study' ? 'focus' : 'dates'}`)
  }
  async function remove() { await supabase.from('plans').delete().eq('id', p.id); reload() }
  return (
    <div className="tl-item">
      <div className="when">{p.start_time ? hm(p.start_time) : 'Any time'}{p.end_time ? <><br />– {hm(p.end_time)}</> : null}</div>
      <div className={`what ${p.kind}`}>
        <div className="grow">
          <b>{p.title}</b>
          {p.notes && <p className="muted">{p.notes}</p>}
          <p className="muted">{mine ? 'You added this' : `${partner?.name || 'Your partner'} added this`}{p.joined ? ` · ${mine ? `${other} is in 💕` : 'you\'re in 💕'}` : ''}</p>
          {!mine && <button className={`pill ${p.joined ? 'on' : ''}`} style={{ minHeight: 36, padding: '6px 12px', marginTop: 6 }} onClick={join}>{p.joined ? 'I\'m in 💕' : 'I\'m in?'}</button>}
        </div>
        <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Delete ${p.title}`} onClick={remove}><X /></button>
      </div>
    </div>
  )
}

export function PlanForm({ kind, day: initialDay, onDone, pickDay }: { kind: 'date' | 'study'; day: string; onDone: () => void; pickDay?: boolean }) {
  const { me } = useCouple()
  const [day, setDay] = useState(initialDay)
  const [from, setFrom] = useState(kind === 'study' ? '16:00' : '19:00')
  const [to, setTo] = useState(kind === 'study' ? '18:00' : '')
  const [title, setTitle] = useState(() => sessionStorage.getItem('sb-idea') ?? '')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  // Tapping an idea below fills the title.
  useEffect(() => {
    const onIdea = () => setTitle(sessionStorage.getItem('sb-idea') ?? '')
    window.addEventListener('sb-idea', onIdea)
    return () => window.removeEventListener('sb-idea', onIdea)
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    await supabase.from('plans').insert({
      couple_id: me.couple_id, user_id: me.id, kind, day, title: title.trim(), notes: notes.trim(),
      start_time: from || null, end_time: to && to > from ? to : null,
    })
    setBusy(false); sessionStorage.removeItem('sb-idea')
    notifyPartner(
      kind === 'date' ? `${me.name || 'Your love'} planned a date 💗` : `${me.name || 'Your love'} wants to study together 📚`,
      `${title.trim()} · ${day === today() ? 'today' : shortDay(day)}${from ? ` at ${hm(from)}` : ''}`,
      `./?tab=${kind === 'study' ? 'focus' : 'dates'}`)
    onDone()
  }

  return (
    <form className="card soft" style={{ padding: 12 }} onSubmit={save}>
      <input className="input" placeholder={kind === 'date' ? 'What are we doing? (or pick an idea below)' : 'What are we studying?'} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      {pickDay && <label className="field">Day<input className="input" type="date" min={today()} value={day} onChange={(e) => setDay(e.target.value)} /></label>}
      <div className="row">
        <label className="field grow">From<input className="input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field grow">To (optional)<input className="input" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <textarea className="input" rows={2} placeholder={kind === 'date' ? 'Ideas, place, what to wear… (optional)' : 'Where, what to bring… (optional)'} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} aria-label="Notes" />
      <div className="row">
        <button className="btn grow" disabled={busy || !title.trim()}>{kind === 'date' ? 'Save date 💗' : 'Save study time 📚'}</button>
        <button type="button" className="btn ghost" onClick={() => { sessionStorage.removeItem('sb-idea'); onDone() }}>Cancel</button>
      </div>
    </form>
  )
}

function Ideas({ onPick }: { onPick: (idea: string) => void }) {
  const [start, setStart] = useState(() => Math.floor(Math.random() * DATE_IDEAS.length))
  const shown = Array.from({ length: 6 }, (_, i) => DATE_IDEAS[(start + i) % DATE_IDEAS.length])
  return (
    <div className="card soft">
      <div className="between"><h2>Date ideas</h2><button className="link" onClick={() => setStart((start + 6) % DATE_IDEAS.length)}>More ideas</button></div>
      <p className="muted">Tap one to plan it on the day you picked.</p>
      <div className="wrap">{shown.map((idea) => <button key={idea} className="pill" onClick={() => onPick(idea)}>{idea}</button>)}</div>
    </div>
  )
}
