import { useState } from 'react'
import { notifyPartner, supabase, type Goal } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { addDays, addMonths, isLastDaysOfMonth, monthStart, prettyMonth, shortDay, today } from '../lib/dates'
import { Back, Tick, X } from '../components/Icons'

export default function Goals() {
  const { me, partner } = useCouple()
  const [scope, setScope] = useState<'day' | 'month'>('day')
  const [month, setMonth] = useState(monthStart())
  const period = scope === 'day' ? today() : month
  const [goals, reload] = useLive<Goal>('goals', me.couple_id, () =>
    supabase.from('goals').select('*').eq('scope', scope).eq('period', period).order('created_at'), [scope, period])

  const mine = goals.filter((g) => g.user_id === me.id)
  const theirs = goals.filter((g) => g.user_id !== me.id)
  const thisMonth = month === monthStart()
  const pastMonth = month < monthStart()

  return (
    <main className="scroll">
      <div className="seg">
        <button className={scope === 'day' ? 'on' : ''} onClick={() => setScope('day')}>Today</button>
        <button className={scope === 'month' ? 'on' : ''} onClick={() => setScope('month')}>This month</button>
      </div>

      {scope === 'month' && (
        <div className="between" style={{ alignItems: 'center' }}>
          <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><Back /></button>
          <h1 className="h" style={{ fontSize: 20 }}>{prettyMonth(month)}</h1>
          <button className="icon-btn" aria-label="Next month" style={{ transform: 'scaleX(-1)' }} disabled={thisMonth} onClick={() => setMonth(addMonths(month, 1))}><Back /></button>
        </div>
      )}
      {scope === 'month' && (pastMonth || isLastDaysOfMonth()) && (
        <div className="card soft"><p><b>Month review time.</b> Tick what you did, and see what {partner?.name || 'your partner'} did.</p></div>
      )}

      <GoalList title="Mine" goals={mine} editable={!pastMonth || scope === 'day'} canAdd={!pastMonth} scope={scope} period={period} reload={reload}
        onAllDone={() => notifyPartner(`${me.name || 'Your love'} finished all ${scope === 'day' ? "today's" : "this month's"} goals 🎉`, 'Go tell them you\'re proud!', './?tab=goals')} />
      {partner && <GoalList title={partner.name} goals={theirs} green scope={scope} period={period} reload={reload} />}

      {(scope === 'day' || thisMonth) && <History scope={scope} />}
    </main>
  )
}

function GoalList({ title, goals, editable, canAdd, green, scope, period, reload, onAllDone }: {
  title: string; goals: Goal[]; editable?: boolean; canAdd?: boolean; green?: boolean
  scope: 'day' | 'month'; period: string; reload: () => void; onAllDone?: () => void
}) {
  const { me } = useCouple()
  const [text, setText] = useState('')
  const done = goals.filter((g) => g.done).length
  const pct = goals.length ? Math.round((done / goals.length) * 100) : 0

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await supabase.from('goals').insert({ couple_id: me.couple_id, user_id: me.id, scope, period, title: text.trim() })
    setText(''); reload()
  }
  async function toggle(g: Goal) {
    await supabase.from('goals').update({ done: !g.done }).eq('id', g.id)
    reload()
    if (!g.done && done + 1 === goals.length && goals.length > 1) onAllDone?.()
  }
  async function remove(g: Goal) { await supabase.from('goals').delete().eq('id', g.id); reload() }

  return (
    <div className="card">
      <div className="between"><h2>{title}</h2><span className="tag">{done} of {goals.length}</span></div>
      <div className={`bar ${green ? 'green' : ''}`}><div style={{ width: `${pct}%` }} /></div>
      {goals.map((g) => (
        <div key={g.id} className={`goal ${g.done ? 'done' : ''}`}>
          {editable ? (
            <button className={`chk ${g.done ? 'on' : ''}`} aria-label={`${g.done ? 'Undo' : 'Done'}: ${g.title}`} onClick={() => toggle(g)}><Tick /></button>
          ) : (
            <span className={`chk ${green ? 'green' : ''} ${g.done ? 'on' : ''}`} aria-hidden="true"><Tick /></span>
          )}
          <span className="grow">{g.title}</span>
          {editable && <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Remove ${g.title}`} onClick={() => remove(g)}><X /></button>}
        </div>
      ))}
      {!goals.length && <p className="muted">{editable ? 'No goals yet. Add one below.' : 'No goals here yet.'}</p>}
      {canAdd && (
        <form className="row" onSubmit={add}>
          <input className="input grow" placeholder={scope === 'day' ? 'A goal for today…' : 'A goal for this month…'} value={text} maxLength={80} onChange={(e) => setText(e.target.value)} aria-label="New goal" />
          <button className="btn small" disabled={!text.trim()}>Add</button>
        </form>
      )}
    </div>
  )
}

/** Earlier days (last 60) or months (last 12), so goals don't disappear. */
function History({ scope }: { scope: 'day' | 'month' }) {
  const { me, partner } = useCouple()
  const before = scope === 'day' ? today() : monthStart()
  const since = scope === 'day' ? addDays(today(), -60) : addMonths(monthStart(), -12)
  const [goals] = useLive<Goal>('goals', me.couple_id, () =>
    supabase.from('goals').select('*').eq('scope', scope).lt('period', before).gte('period', since)
      .order('period', { ascending: false }).order('created_at'), [scope, before])

  const periods = [...new Set(goals.map((g) => g.period))]
  const count = (list: Goal[]) => `${list.filter((g) => g.done).length}/${list.length}`
  const people = [{ id: me.id, name: 'Me' }, ...(partner ? [{ id: partner.id, name: partner.name }] : [])]

  return (
    <div className="card">
      <h2>{scope === 'day' ? 'Past days' : 'Past months'}</h2>
      {!periods.length && <p className="muted">Nothing yet. Your {scope === 'day' ? 'daily' : 'monthly'} goals will be kept here.</p>}
      {periods.map((p) => {
        const items = goals.filter((g) => g.period === p)
        return (
          <details key={p} className="hist">
            <summary>
              <span>{scope === 'day' ? shortDay(p) : prettyMonth(p)}</span>
              <span className="muted" style={{ fontWeight: 700 }}>{people.map((u) => `${u.name} ${count(items.filter((g) => g.user_id === u.id))}`).join(' · ')}</span>
            </summary>
            {people.map((u) => {
              const list = items.filter((g) => g.user_id === u.id)
              if (!list.length) return null
              return (
                <div key={u.id} style={{ marginTop: 6 }}>
                  <span className="tag">{u.name}</span>
                  {list.map((g) => (
                    <div key={g.id} className={`goal ${g.done ? 'done' : ''}`} style={{ minHeight: 36 }}>
                      <span className={`chk ${u.id !== me.id ? 'green' : ''} ${g.done ? 'on' : ''}`} style={{ width: 24, height: 24 }} aria-label={g.done ? 'done' : 'not done'}><Tick /></span>
                      <span className="grow">{g.title}</span>
                    </div>
                  ))}
                </div>
              )
            })}
          </details>
        )
      })}
    </div>
  )
}
