import { useEffect, useRef, useState } from 'react'
import { supabase, type Profile } from '../lib/supabase'
import { useCouple } from '../lib/live'
import { clock, shortDay, today } from '../lib/dates'
import { Heart } from './Icons'
import type { Tab } from '../Home'

type Toast = { id: number; title: string; body: string; tab: Tab }
type Row = Record<string, unknown>
let seq = 0

/** Little pop-up messages when something arrives from your partner while the app is open. */
export default function Toasts({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  const { me, partner } = useCouple()
  const [toasts, setToasts] = useState<Toast[]>([])
  const tabRef = useRef(tab)
  tabRef.current = tab
  const pRef = useRef<Profile | null>(partner)
  pRef.current = partner
  const lastFocus = useRef(partner?.focus_until ?? null)

  useEffect(() => {
    if (!me.couple_id) return
    const name = () => pRef.current?.name || (me.role === 'her' ? 'He' : 'She')
    const show = (title: string, body: string, to: Tab) => {
      if (tabRef.current === to && to === 'chat') return // already looking at it
      const id = ++seq
      setToasts((t) => [...t.slice(-2), { id, title, body, tab: to }])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000)
    }
    const fromPartner = (r: Row) => r.user_id !== me.id
    const filter = `couple_id=eq.${me.couple_id}`
    const on = (table: string, event: 'INSERT' | 'UPDATE', fn: (r: Row) => void) =>
      ch.on('postgres_changes', { event, schema: 'public', table, filter }, (p) => fn(p.new as Row))

    const ch = supabase.channel(`toasts-${me.id}-${++seq}`)
    on('messages', 'INSERT', (r) => fromPartner(r) && show(`${name()} 💬`, String(r.body).slice(0, 90), 'chat'))
    on('attention', 'INSERT', (r) => fromPartner(r) && show(`${name()} needs you ${String(r.time_label).toLowerCase()} 💗`, String(r.note || 'Tap to say you\'re on it.'), 'us'))
    on('attention', 'UPDATE', (r) => !fromPartner(r) && r.acked && show(`${name()} is on it 💕`, `For "${r.time_label}"`, 'us'))
    on('checkins', 'INSERT', (r) => fromPartner(r) && show(`${name()} checked in 💌`, 'New notes are waiting for you.', me.role === 'her' ? 'us' : 'notes'))
    const seenAnswers = new Set<string>()
    on('aspects', 'UPDATE', (r) => me.role === 'her' && r.answer && !seenAnswers.has(`${r.id}${r.answer}`) && seenAnswers.add(`${r.id}${r.answer}`) && show(
      `${name()} answered: ${r.answer === 'yes' ? 'I can 💗' : 'not today'}`, `${r.text}${r.reason ? ` · ${r.reason}` : ''}`.slice(0, 110), 'us'))
    on('plans', 'INSERT', (r) => fromPartner(r) && show(
      r.kind === 'study' ? `${name()} planned study time 📚` : `${name()} planned a date 💗`,
      `${r.title} · ${r.day === today() ? 'today' : shortDay(String(r.day))}`, r.kind === 'study' ? 'focus' : 'dates'))
    on('plans', 'UPDATE', (r) => !fromPartner(r) && r.joined && show(`${name()} is in! 💕`, String(r.title), r.kind === 'study' ? 'focus' : 'dates'))
    on('goals', 'UPDATE', (r) => fromPartner(r) && r.done && show(`${name()} finished a goal 🎉`, String(r.title), 'goals'))
    ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter }, (p) => {
      const r = p.new as Row
      if (r.id === me.id) return
      const until = (r.focus_until as string | null) ?? null
      if (until && until !== lastFocus.current && until > new Date().toISOString())
        show(`${name()} started focusing 🎀`, `Until ${clock(until)}${r.focus_label ? ` · ${r.focus_label}` : ''}. Join?`, 'focus')
      lastFocus.current = until
    })
    ch.subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [me.id, me.couple_id, me.role])

  if (!toasts.length) return null
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} className="toast" onClick={() => { go(t.tab); setToasts((x) => x.filter((y) => y.id !== t.id)) }}>
          <span style={{ color: 'var(--pink)', flex: 'none' }}><Heart size={26} /></span>
          <span className="grow"><b style={{ color: 'var(--text)' }}>{t.title}</b><span>{t.body}</span></span>
        </button>
      ))}
    </div>
  )
}
