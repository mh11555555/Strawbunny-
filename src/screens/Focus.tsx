import { useEffect, useRef, useState } from 'react'
import { notifyPartner, supabase, type FocusSession, type Plan } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { addDays, clock, shortDay, today, ymd } from '../lib/dates'
import { Bunny, Kitty, Plus } from '../components/Icons'
import { PlanForm, PlanRow } from './Dates'

type Mode = 'focus' | 'break'
type Timer = {
  mode: Mode
  minutes: number
  label: string
  startedAt: number | null // when this focus round began
  endsAt: number | null // set while running
  left: number // ms left while paused / idle
  paused: boolean // was it ever paused (then it isn't "pure")
}
const KEY = 'sb-timer'
const FOCUS_PRESETS = [15, 25, 45, 60]
const BREAK_PRESETS = [5, 10, 15]

const fresh = (mode: Mode, minutes: number, label = ''): Timer =>
  ({ mode, minutes, label, startedAt: null, endsAt: null, left: minutes * 60000, paused: false })
const load = (): Timer => { try { return JSON.parse(localStorage.getItem(KEY)!) ?? fresh('focus', 25) } catch { return fresh('focus', 25) } }

export const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`)

let audio: AudioContext | null = null
function unlockSound() {
  try { audio ??= new AudioContext(); void audio.resume() } catch { /* no sound */ }
}
function chime() {
  if (!audio) return
  const t = audio.currentTime
  ;[784, 988, 1319].forEach((f, i) => {
    const o = audio!.createOscillator(), g = audio!.createGain()
    o.type = 'sine'; o.frequency.value = f
    g.gain.setValueAtTime(0, t + i * 0.18); g.gain.linearRampToValueAtTime(0.25, t + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.18 + 0.9)
    o.connect(g).connect(audio!.destination); o.start(t + i * 0.18); o.stop(t + i * 0.18 + 1)
  })
}

/** Pink focus timer, study timeline for both of us, and focus history. */
export default function Focus() {
  return (
    <main className="scroll">
      <FocusTimer />
      <StudyTimeline />
      <History />
    </main>
  )
}

function FocusTimer() {
  const { me, partner } = useCouple()
  const [t, setT] = useState<Timer>(load)
  const [now, setNow] = useState(Date.now())
  const [msg, setMsg] = useState('')
  const [custom, setCustom] = useState('')
  const finishing = useRef(false)
  const wake = useRef<{ release: () => Promise<void> } | null>(null)

  const running = t.endsAt !== null
  const left = running ? Math.max(0, t.endsAt! - now) : t.left
  const total = t.minutes * 60000
  const isHer = me.role === 'her'

  function save(next: Timer) { localStorage.setItem(KEY, JSON.stringify(next)); setT(next) }
  async function share(until: number | null, label = '') {
    await supabase.from('profiles').update({ focus_until: until ? new Date(until).toISOString() : null, focus_label: label }).eq('id', me.id)
  }
  async function keepAwake(on: boolean) {
    try {
      if (on && !wake.current) wake.current = await (navigator as unknown as { wakeLock: { request: (k: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen')
      if (!on && wake.current) { await wake.current.release(); wake.current = null }
    } catch { /* not supported */ }
  }
  async function logSession(minutes: number, pure: boolean, startedAt: number, label: string) {
    if (minutes < 1) return
    await supabase.from('focus_sessions').insert({ couple_id: me.couple_id, user_id: me.id, started_at: new Date(startedAt).toISOString(), minutes, label, pure })
  }

  // Tick while running; also catches up when the app comes back from the background.
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    keepAwake(true)
    return () => { clearInterval(id) }
  }, [running])

  useEffect(() => {
    if (!running || left > 0 || finishing.current) return
    finishing.current = true
    const done = t
    chime(); keepAwake(false)
    if (done.mode === 'focus') {
      const brk = done.minutes >= 45 ? 10 : 5
      save(fresh('break', brk, done.label))
      setMsg(done.paused ? `Done! ${dur(done.minutes)} of focus 💗 Take a ${brk} minute break.` : `Pure focus! ${dur(done.minutes)} without stopping 🎀 Take a ${brk} minute break.`)
      share(null)
      logSession(done.minutes, !done.paused, done.startedAt ?? Date.now() - total, done.label).finally(() => { finishing.current = false })
    } else {
      save(fresh('focus', Number(localStorage.getItem('sb-focus-min')) || 25, done.label))
      setMsg('Break is over. Ready for another round? 🍓')
      finishing.current = false
    }
  }, [running, left]) // eslint-disable-line react-hooks/exhaustive-deps

  function start() {
    unlockSound(); setMsg('')
    const endsAt = Date.now() + t.left
    save({ ...t, endsAt, startedAt: t.startedAt ?? Date.now() })
    setNow(Date.now())
    if (t.mode === 'focus') { localStorage.setItem('sb-focus-min', String(t.minutes)); share(endsAt, t.label) }
  }
  function pause() {
    save({ ...t, endsAt: null, left, paused: t.mode === 'focus' ? true : t.paused })
    keepAwake(false)
    if (t.mode === 'focus') share(null)
  }
  function stop() {
    if (t.mode === 'focus' && t.startedAt) {
      const minutes = Math.floor((total - left) / 60000)
      logSession(minutes, false, t.startedAt, t.label)
      if (minutes >= 1) setMsg(`Saved ${dur(minutes)} of focus. Proud of you 💗`)
      share(null)
    }
    keepAwake(false)
    save(fresh(t.mode, t.minutes, t.label))
  }
  const setMinutes = (m: number) => save(fresh(t.mode, m, t.label))
  const setMode = (mode: Mode) => save(fresh(mode, mode === 'focus' ? Number(localStorage.getItem('sb-focus-min')) || 25 : 5, t.label))

  // Partner is focusing right now?
  const pUntil = partner?.focus_until ? new Date(partner.focus_until).getTime() : 0
  const partnerOn = pUntil > now
  function joinPartner() {
    const minutes = Math.max(1, Math.ceil((pUntil - Date.now()) / 60000))
    unlockSound()
    const next = { ...fresh('focus', minutes, partner?.focus_label || t.label), endsAt: pUntil, startedAt: Date.now() }
    save(next); setNow(Date.now()); share(pUntil, next.label)
    notifyPartner(`${me.name || 'Your love'} is studying with you 🎀`, 'Focus buddies!', './?tab=focus')
  }

  const R = 92, C = 2 * Math.PI * R
  const frac = total ? left / total : 0
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000)
  const idle = !running && t.left === total

  return (
    <>
      {partnerOn && !running && (
        <div className="card soft">
          <p><b>🎀 {partner!.name} is focusing</b> until {clock(partner!.focus_until!)}{partner!.focus_label ? ` · ${partner!.focus_label}` : ''}</p>
          <button className="btn small" onClick={joinPartner}>Focus with {isHer ? 'him' : 'her'} until then</button>
        </div>
      )}
      <div className="card" style={{ alignItems: 'center', textAlign: 'center' }}>
        {idle && (
          <div className="seg" style={{ width: '100%' }}>
            <button className={t.mode === 'focus' ? 'on' : ''} onClick={() => setMode('focus')}>Focus</button>
            <button className={t.mode === 'break' ? 'on' : ''} onClick={() => setMode('break')}>Break</button>
          </div>
        )}
        <div className="timer">
          <svg width="230" height="230" viewBox="0 0 220 220" role="img" aria-label={`${mm} minutes ${ss} seconds left`}>
            <circle cx="110" cy="110" r={R} fill="none" style={{ stroke: 'var(--ring)' }} strokeWidth="14" />
            <circle cx="110" cy="110" r={R} fill="none" style={{ stroke: t.mode === 'focus' ? 'var(--pink)' : '#F48FB1', transition: 'stroke-dasharray .25s linear' }} strokeWidth="14" strokeLinecap="round"
              strokeDasharray={`${Math.max(0.01, frac * C)} ${C}`} transform="rotate(-90 110 110)" />
            {/* little hearts around the ring */}
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * 2 * Math.PI - Math.PI / 2
              return <circle key={i} cx={110 + Math.cos(a) * 108} cy={110 + Math.sin(a) * 108} r="2" style={{ fill: i / 12 < 1 - frac ? 'var(--line2)' : 'var(--pink)' }} />
            })}
          </svg>
          <div className="in">
            {isHer ? <Bunny size={40} /> : <Kitty size={40} />}
            <span className="time">{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</span>
            <span className="tag">{t.mode === 'focus' ? (running ? 'Pure focus 🎀' : 'Focus') : 'Break 🍓'}</span>
          </div>
        </div>

        {idle && (
          <>
            <div className="wrap" style={{ justifyContent: 'center' }}>
              {(t.mode === 'focus' ? FOCUS_PRESETS : BREAK_PRESETS).map((m) => (
                <button key={m} className={`pill ${t.minutes === m ? 'on' : ''}`} onClick={() => setMinutes(m)}>{m} min</button>
              ))}
              <input className="input" style={{ width: 92, minHeight: 44, borderRadius: 999, textAlign: 'center' }} inputMode="numeric" placeholder="Other" value={custom} aria-label="Other minutes"
                onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                onBlur={() => { const n = Number(custom); if (n >= 1 && n <= 300) setMinutes(n); setCustom('') }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            </div>
            {t.mode === 'focus' && <input className="input" placeholder="What are you studying? (optional)" value={t.label} maxLength={40} onChange={(e) => save({ ...t, label: e.target.value })} aria-label="What are you studying" />}
          </>
        )}
        {!idle && t.label && t.mode === 'focus' && <p className="muted">{t.label}</p>}

        <div className="row" style={{ width: '100%' }}>
          {running ? <button className="btn grow" onClick={pause}>Pause</button>
            : <button className="btn grow" onClick={start}>{idle ? (t.mode === 'focus' ? 'Start focus' : 'Start break') : 'Keep going'}</button>}
          {!idle && <button className="btn ghost" onClick={stop}>{t.mode === 'focus' ? 'Stop' : 'Skip'}</button>}
        </div>
        {msg && <p className="notice" style={{ width: '100%' }}>{msg}</p>}
        {running && t.mode === 'focus' && <p className="muted">Keep Strawbunny open; the screen stays on while you focus. Pausing means it won't count as pure focus.</p>}
      </div>
    </>
  )
}

function StudyTimeline() {
  const { me, partner } = useCouple()
  const [adding, setAdding] = useState(false)
  const [plans, reload] = useLive<Plan>('plans', me.couple_id, () =>
    supabase.from('plans').select('*').eq('kind', 'study').gte('day', today()).lte('day', addDays(today(), 14))
      .order('day').order('start_time', { nullsFirst: true }))
  const days = [...new Set(plans.map((p) => p.day))]
  return (
    <div className="card">
      <h2>Study together</h2>
      <p className="muted">Plan when you both sit down to study and focus. {partner?.name || 'Your partner'} can tap "I'm in".</p>
      {days.map((d) => (
        <div key={d} className="tl">
          <span className="tag">{d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : shortDay(d)}</span>
          {plans.filter((p) => p.day === d).map((p) => <PlanRow key={p.id} p={p} reload={reload} />)}
        </div>
      ))}
      {!plans.length && !adding && <p className="muted">No study time planned for the next two weeks.</p>}
      {adding ? <PlanForm kind="study" day={today()} pickDay onDone={() => { setAdding(false); reload() }} />
        : <button className="btn ghost small" onClick={() => setAdding(true)} style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}><Plus /> Plan study time</button>}
    </div>
  )
}

function History() {
  const { me, partner } = useCouple()
  const [who, setWho] = useState(me.id)
  const since = addDays(today(), -60)
  const [all] = useLive<FocusSession>('focus_sessions', me.couple_id, () =>
    supabase.from('focus_sessions').select('*').gte('started_at', new Date(since).toISOString()).order('started_at', { ascending: false }))
  const list = all.filter((s) => s.user_id === who)
  const dayOf = (s: FocusSession) => ymd(new Date(s.started_at))
  const sum = (xs: FocusSession[]) => xs.reduce((a, s) => a + s.minutes, 0)
  const week = addDays(today(), -6)
  const todayMin = sum(list.filter((s) => dayOf(s) === today()))
  const weekList = list.filter((s) => dayOf(s) >= week)
  const pure = weekList.filter((s) => s.pure).length
  // Streak: days in a row (up to today or yesterday) with any focus.
  const days = new Set(list.map(dayOf))
  let streak = 0
  for (let d = days.has(today()) ? today() : addDays(today(), -1); days.has(d); d = addDays(d, -1)) streak++
  const byDay = [...new Set(list.map(dayOf))]

  return (
    <div className="card">
      <h2>Focus history</h2>
      {partner && (
        <div className="seg">
          <button className={who === me.id ? 'on' : ''} onClick={() => setWho(me.id)}>Me</button>
          <button className={who === partner.id ? 'on' : ''} onClick={() => setWho(partner.id)}>{partner.name}</button>
        </div>
      )}
      <div className="stats">
        <div className="stat"><span className="tag">Today</span><span className="big-num">{dur(todayMin)}</span></div>
        <div className="stat"><span className="tag">7 days</span><span className="big-num">{dur(sum(weekList))}</span></div>
        <div className="stat"><span className="tag">Pure 🎀</span><span className="big-num">{pure}</span></div>
      </div>
      {streak > 1 && <p className="notice">{streak} days in a row! 🔥</p>}
      {!list.length && <p className="muted">No focus sessions yet. Finished timers show up here.</p>}
      {byDay.slice(0, 30).map((d) => {
        const items = list.filter((s) => dayOf(s) === d)
        return (
          <details key={d} className="hist" open={d === today()}>
            <summary><span>{d === today() ? 'Today' : shortDay(d)}</span><span className="muted" style={{ fontWeight: 700 }}>{dur(sum(items))} · {items.length} session{items.length > 1 ? 's' : ''}</span></summary>
            {items.map((s) => (
              <div key={s.id} className="slot" style={{ background: 'var(--card)', marginTop: 4 }}>
                <span>{clock(s.started_at)} · {dur(s.minutes)}{s.label ? ` · ${s.label}` : ''}</span>
                <b className={s.pure ? 'k-busy' : 'k-maybe'}>{s.pure ? 'Pure 🎀' : 'Stopped early'}</b>
              </div>
            ))}
          </details>
        )
      })}
    </div>
  )
}
