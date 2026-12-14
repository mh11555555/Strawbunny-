import { useEffect, useRef, useState } from 'react'
import { notifyPartner, supabase } from '../lib/supabase'
import { useCouple } from '../lib/live'
import { daysBetween, today } from '../lib/dates'

/**
 * Her daily check-in: a few cute questions, one at a time. Each answer goes to him
 * as its own note, labelled by kind. (No AI: free. AI can be added later.)
 */
const QUESTIONS: { kind: string; ask: string[] }[] = [
  { kind: 'Feeling', ask: ['How are you really feeling today?', "How's your heart today, honestly?", 'Your mood today, in a few words?'] },
  { kind: 'On her mind', ask: ['Is anything bothering you or stressing you out?', 'Anything weighing on your mind today?', 'Anything annoying you today? Let it out.'] },
  { kind: 'Needs', ask: ['What do you need from {him} today?', 'How can {him} make your day better?', 'What would make you feel loved today?'] },
  { kind: 'Wants to do', ask: ["Anything you'd love to do together soon?", 'A date idea, a food craving or a game you want to play?', 'If you could plan your next date, what would it be?'] },
  { kind: 'Anything else', ask: ['Anything else in your head? Say anything.', 'Anything else you want {him} to know?', 'Last one: anything at all on your mind?'] },
]

type Answer = { kind: string; question: string; text: string }
const KEY = () => `sb-checkin2-${today()}`

export default function Checkin() {
  const { me, partner } = useCouple()
  const him = partner?.name || 'him'
  const variant = daysBetween('2026-01-01', today()) % 3
  const questions = QUESTIONS.map((q) => ({ kind: q.kind, text: q.ask[variant].replaceAll('{him}', him) }))

  const saved = JSON.parse(localStorage.getItem(KEY()) ?? 'null') as { answers: (Answer | null)[]; sent: number | null } | null
  const [answers, setAnswers] = useState<(Answer | null)[]>(saved?.answers ?? [])
  const [sent, setSent] = useState<number | null>(saved?.sent ?? null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { localStorage.setItem(KEY(), JSON.stringify({ answers, sent })) }, [answers, sent])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [answers.length, sent])

  const step = answers.length // index of the question being asked
  const finished = step >= questions.length
  const given = answers.filter((a): a is Answer => Boolean(a))

  function answer(e?: React.FormEvent) {
    e?.preventDefault()
    const t = text.trim()
    if (!t || finished) return
    setAnswers([...answers, { kind: questions[step].kind, question: questions[step].text, text: t }])
    setText('')
  }
  const skip = () => !finished && setAnswers([...answers, null])
  const undo = () => { setAnswers(answers.slice(0, -1)); setText(answers[answers.length - 1]?.text ?? '') }

  async function send() {
    setBusy(true); setErr('')
    const { data: checkin, error } = await supabase.from('checkins')
      .insert({ couple_id: me.couple_id, user_id: me.id, transcript: given }).select('id').single()
    if (!error && checkin) {
      const { error: e2 } = await supabase.from('aspects').insert(given.map((a) => ({
        couple_id: me.couple_id, checkin_id: checkin.id, kind: a.kind, text: a.text,
      })))
      if (e2) setErr(e2.message)
      else {
        setSent(given.length)
        notifyPartner(`${me.name || 'She'} checked in 💌`, `${given.length} little note${given.length === 1 ? '' : 's'} for you today`, './?tab=notes')
      }
    } else setErr(error?.message ?? 'Could not send. Try again?')
    setBusy(false)
  }

  function again() { setAnswers([]); setSent(null); setText('') }

  return (
    <>
      <main className="scroll">
        <div>
          <h1 className="h" style={{ fontSize: 22 }}>Daily check-in</h1>
          <p className="muted">Answer what you want, skip what you don't. Each answer goes to {him} as a little note.</p>
        </div>
        <div className="chat">
          {questions.slice(0, Math.min(step + 1, questions.length)).map((q, i) => (
            <div key={i} style={{ display: 'contents' }}>
              <div className="bub them pop">{q.text}</div>
              {answers[i] && <div className="bub me">{answers[i]!.text}</div>}
              {i < step && !answers[i] && <div className="bub me" style={{ opacity: .5 }}>skipped</div>}
            </div>
          ))}
        </div>
        {err && <div className="error">{err}</div>}

        {sent !== null ? (
          <div className="card soft pop" style={{ alignItems: 'center', textAlign: 'center' }}>
            <h2>Sent to {him}</h2>
            <p>{sent ? `He got ${sent} little note${sent > 1 ? 's' : ''}. You'll see his answers on the Us page.` : 'Nothing to pass on this time, and that\'s okay.'}</p>
            <button className="link" onClick={again}>Start another check-in</button>
          </div>
        ) : finished ? (
          <div className="card soft pop">
            <h2>{given.length ? `All done! Send ${given.length} note${given.length > 1 ? 's' : ''} to ${him}?` : 'You skipped everything, and that\'s okay.'}</h2>
            <div className="row">
              {given.length > 0 && <button className="btn grow" disabled={busy} onClick={send}>Send to {him}</button>}
              <button className="btn ghost" onClick={undo}>Go back</button>
            </div>
          </div>
        ) : step > 0 && (
          <button className="link" style={{ alignSelf: 'flex-start' }} onClick={undo}>Go back</button>
        )}
        <div ref={end} />
      </main>
      {!finished && sent === null && (
        <form className="composer" onSubmit={answer}>
          <textarea className="input grow" rows={1} placeholder="Type what's in your head…" value={text} aria-label="Your answer"
            onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }} />
          {text.trim() ? <button className="btn">Next</button> : <button type="button" className="btn ghost" onClick={skip}>Skip</button>}
        </form>
      )}
    </>
  )
}
