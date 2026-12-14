import { useEffect, useRef, useState } from 'react'
import { callFn } from '../lib/supabase'
import { useCouple } from '../lib/live'
import { today } from '../lib/dates'
import { Typing } from '../components/Icons'

type Turn = { role: 'user' | 'assistant'; content: string }
const KEY = () => `sb-checkin-${today()}`

/** Her daily chat with the app. When she's done, it's sorted into notes for him. */
export default function Checkin() {
  const { partner } = useCouple()
  const him = partner?.name || 'him'
  const saved = JSON.parse(localStorage.getItem(KEY()) ?? 'null') as { turns: Turn[]; sent: number | null } | null
  const [turns, setTurns] = useState<Turn[]>(saved?.turns ?? [])
  const [sent, setSent] = useState<number | null>(saved?.sent ?? null)
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const started = useRef(false)

  useEffect(() => { localStorage.setItem(KEY(), JSON.stringify({ turns, sent })) }, [turns, sent])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [turns, thinking, sent])

  async function next(history: Turn[]) {
    setThinking(true); setErr('')
    try {
      const { reply } = await callFn<{ reply: string }>('checkin', { messages: history })
      setTurns([...history, { role: 'assistant', content: reply }])
    } catch (e) {
      setErr((e as Error).message || 'Something went wrong. Try again?')
    } finally { setThinking(false) }
  }

  // Open with a first question.
  useEffect(() => {
    if (!turns.length && !started.current) { started.current = true; next([]) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function say(e?: React.FormEvent) {
    e?.preventDefault()
    const t = text.trim()
    if (!t || thinking) return
    const h = [...turns, { role: 'user' as const, content: t }]
    setTurns(h); setText(''); next(h)
  }

  async function finish() {
    setThinking(true); setErr('')
    try {
      const { count } = await callFn<{ count: number }>('checkin', { messages: turns, finish: true })
      setSent(count)
    } catch (e) {
      setErr((e as Error).message || 'Could not send. Try again?')
    } finally { setThinking(false) }
  }

  function again() { setTurns([]); setSent(null); started.current = true; next([]) }

  const answered = turns.some((t) => t.role === 'user')

  return (
    <>
      <main className="scroll">
        <div>
          <h1 className="h" style={{ fontSize: 22 }}>Daily check-in</h1>
          <p className="muted">Say it however it comes out. I'll pass it to {him} gently, sorted into little notes.</p>
        </div>
        <div className="chat">
          {turns.map((t, i) => <div key={i} className={`bub ${t.role === 'user' ? 'me' : 'them'}`}>{t.content}</div>)}
          {thinking && <div className="bub them"><Typing /></div>}
        </div>
        {err && <div className="error">{err} <button className="link" onClick={() => (!turns.length || turns[turns.length - 1].role === 'user' ? next(turns) : finish())}>Retry</button></div>}
        {sent !== null ? (
          <div className="card soft pop" style={{ alignItems: 'center', textAlign: 'center' }}>
            <h2>Sent to {him}</h2>
            <p>{sent ? `He got ${sent} little note${sent > 1 ? 's' : ''}. You'll see his answers on the Us page.` : 'Nothing to pass on this time, and that\'s okay.'}</p>
            <button className="link" onClick={again}>Start another check-in</button>
          </div>
        ) : answered && (
          <button className="btn" disabled={thinking} onClick={finish}>I'm done, send to {him}</button>
        )}
        <div ref={end} />
      </main>
      {sent === null && (
        <form className="composer" onSubmit={say}>
          <textarea className="input grow" rows={1} placeholder="Type what's in your head…" value={text} aria-label="Your answer"
            onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }} />
          <button className="btn" disabled={!text.trim() || thinking}>Send</button>
        </form>
      )}
    </>
  )
}
