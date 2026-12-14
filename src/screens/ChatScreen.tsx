import { useEffect, useRef, useState } from 'react'
import { notifyPartner, supabase, type Message } from '../lib/supabase'
import { useCouple, useLive } from '../lib/live'
import { clock } from '../lib/dates'

export default function ChatScreen() {
  const { me, partner } = useCouple()
  const [msgs, reload] = useLive<Message>('messages', me.couple_id, () =>
    supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(200))
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const list = [...msgs].reverse()

  useEffect(() => { end.current?.scrollIntoView() }, [msgs.length])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    await supabase.from('messages').insert({ couple_id: me.couple_id, user_id: me.id, body })
    reload()
    notifyPartner(me.name || 'New message', body.slice(0, 120), './?tab=chat')
  }

  let lastDay = ''
  return (
    <>
      <main className="scroll">
        {!list.length && <div className="card soft"><p>Say hi to {partner?.name || 'your love'}.</p></div>}
        <div className="chat">
          {list.map((m) => {
            const d = new Date(m.created_at).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
            const showDay = d !== lastDay; lastDay = d
            return (
              <div key={m.id} style={{ display: 'contents' }}>
                {showDay && <p className="muted" style={{ textAlign: 'center', margin: '6px 0' }}>{d}</p>}
                <div className={`bub ${m.user_id === me.id ? 'me' : 'them'}`}>{m.body}
                  <div className="bub-time" style={m.user_id === me.id ? { color: '#FFE0EA' } : undefined}>{clock(m.created_at)}</div>
                </div>
              </div>
            )
          })}
        </div>
        <div ref={end} />
      </main>
      <form className="composer" onSubmit={send}>
        <textarea className="input grow" rows={1} placeholder="Message…" value={text} aria-label="Message"
          onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }} />
        <button className="btn" disabled={!text.trim()}>Send</button>
      </form>
    </>
  )
}
