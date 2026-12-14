import { useState } from 'react'
import { supabase, type PeriodStart } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { cycleInfo, parseYmd, today } from '../lib/dates'
import { X } from '../components/Icons'

const FEELINGS = ['Cramps', 'Cravings', 'Bloated', 'Headache', 'Tired', 'Moody', 'Clingy', 'Emotional', 'Energetic', 'Happy', 'Cute', 'Need cuddles']

/** Her cycle: when her period started, where she is now, and how she feels. */
export default function Cycle() {
  const { me, partner, reloadProfiles } = useCouple()
  const [starts, reload] = useLive<PeriodStart>('period_starts', me.couple_id, () =>
    supabase.from('period_starts').select('*').eq('user_id', me.id).order('start_date', { ascending: false }))
  const [pick, setPick] = useState(today())
  const [showLog, setShowLog] = useState(false)
  const info = cycleInfo(starts.map((s) => s.start_date), me.cycle_length, me.period_length)

  async function logStart(date: string) {
    await supabase.from('period_starts').upsert({ couple_id: me.couple_id, user_id: me.id, start_date: date }, { onConflict: 'user_id,start_date' })
    setShowLog(false); reload()
  }
  async function remove(id: string) { await supabase.from('period_starts').delete().eq('id', id); reload() }
  async function update(fields: Record<string, unknown>) {
    await supabase.from('profiles').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', me.id)
    reloadProfiles()
  }
  const toggleFeeling = (f: string) => update({ feelings: me.feelings?.includes(f) ? me.feelings.filter((x) => x !== f) : [...(me.feelings ?? []), f] })

  const R = 70, C = 2 * Math.PI * R
  const frac = info ? Math.min(1, info.day / info.length) : 0

  return (
    <main className="scroll">
      <div className="card" style={{ alignItems: 'center', textAlign: 'center' }}>
        <svg width="180" height="180" viewBox="0 0 170 170" role="img" aria-label={info ? `Cycle day ${info.day} of ${info.length}` : 'No period logged yet'}>
          <circle cx="85" cy="85" r={R} fill="none" stroke="#FCE4EC" strokeWidth="16" />
          {info && <circle cx="85" cy="85" r={R} fill="none" stroke={info.phase === 'Period' ? '#E63950' : '#C72C63'} strokeWidth="16" strokeLinecap="round"
            strokeDasharray={`${Math.max(4, frac * C)} ${C}`} transform="rotate(-90 85 85)" />}
          <text x="85" y="80" textAnchor="middle" fontFamily="Fredoka" fontWeight="600" fontSize="32" fill="#4A2530">{info ? `Day ${info.day}` : '–'}</text>
          <text x="85" y="104" textAnchor="middle" fontFamily="Nunito" fontWeight="700" fontSize="13" fill="#8A5A68">{info ? info.phase.toLowerCase() : 'log your period'}</text>
        </svg>
        {info && <p className="muted">{info.phase === 'Late' ? `${info.day - info.length} day${info.day - info.length > 1 ? 's' : ''} later than usual` : `Next period in about ${info.nextIn} day${info.nextIn === 1 ? '' : 's'}`}</p>}
        {info && <p>{info.tipForHer}</p>}
        {showLog ? (
          <div className="row" style={{ width: '100%' }}>
            <input className="input grow" type="date" max={today()} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Start date" />
            <button className="btn small" onClick={() => logStart(pick)}>Save</button>
          </div>
        ) : (
          <div className="row" style={{ width: '100%' }}>
            <button className="btn grow" onClick={() => logStart(today())}>My period started today</button>
            <button className="btn ghost small" onClick={() => setShowLog(true)}>Other day</button>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Today I'm feeling</h2>
        <div className="wrap">{FEELINGS.map((f) => <button key={f} className={`pill ${me.feelings?.includes(f) ? 'on' : ''}`} onClick={() => toggleFeeling(f)}>{f}</button>)}</div>
        {me.feelings?.length > 0 && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => update({ feelings: [] })}>Clear</button>}
      </div>

      <div className="card">
        <div className="between" style={{ alignItems: 'center' }}>
          <span style={{ fontWeight: 700 }}>Share my cycle with {partner?.name || 'him'}</span>
          <button role="switch" aria-checked={me.share_cycle} aria-label="Share my cycle" onClick={() => update({ share_cycle: !me.share_cycle })}
            style={{ width: 52, height: 32, borderRadius: 999, border: 0, background: me.share_cycle ? 'var(--pink)' : '#E3C9D1', position: 'relative', flex: 'none' }}>
            <span style={{ position: 'absolute', top: 4, left: me.share_cycle ? 24 : 4, width: 24, height: 24, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
          </button>
        </div>
        <p className="muted">{me.share_cycle ? 'He sees your cycle day and a tip on how to be sweet to you.' : 'Your cycle is private. Your mood and feelings are still shared.'}</p>
        <div className="row">
          <label className="field grow">Usual cycle (days)
            <input className="input" type="number" min={18} max={45} value={me.cycle_length} onChange={(e) => update({ cycle_length: Math.min(45, Math.max(18, Number(e.target.value) || 28)) })} />
          </label>
          <label className="field grow">Period lasts (days)
            <input className="input" type="number" min={1} max={10} value={me.period_length} onChange={(e) => update({ period_length: Math.min(10, Math.max(1, Number(e.target.value) || 5)) })} />
          </label>
        </div>
      </div>

      {starts.length > 0 && (
        <div className="card">
          <h2>Past periods</h2>
          {starts.slice(0, 8).map((s) => (
            <div key={s.id} className="slot">
              <span>{parseYmd(s.start_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
              <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label="Remove" onClick={() => remove(s.id)}><X /></button>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
