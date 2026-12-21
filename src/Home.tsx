import { useEffect, useState } from 'react'
import { supabase, type Aspect, type Attention, type Message } from './lib/supabase'
import { useCouple, useLive } from './lib/live'
import { prettyDay, today } from './lib/dates'
import { Bunny, Calendar, Chat, Check, Gear, Heart, Kitty, Moon, Notes, Sparkle, Timer } from './components/Icons'
import Toasts from './components/Toasts'
import Us from './screens/Us'
import Checkin from './screens/Checkin'
import HerNotes from './screens/HerNotes'
import Goals from './screens/Goals'
import Cycle from './screens/Cycle'
import ChatScreen from './screens/ChatScreen'
import Settings from './screens/Settings'
import Dates from './screens/Dates'
import Focus from './screens/Focus'

export type Tab = 'us' | 'checkin' | 'notes' | 'goals' | 'cycle' | 'dates' | 'focus' | 'chat'

const CHAT_SEEN = 'sb-chat-seen'

export default function Home() {
  const { me, partner } = useCouple()
  const isHer = me.role === 'her'
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = isHer
    ? [
        { id: 'us', label: 'Us', icon: <Heart /> },
        { id: 'checkin', label: 'Check-in', icon: <Sparkle /> },
        { id: 'goals', label: 'Goals', icon: <Check /> },
        { id: 'cycle', label: 'Cycle', icon: <Moon /> },
        { id: 'dates', label: 'Dates', icon: <Calendar /> },
        { id: 'focus', label: 'Focus', icon: <Timer /> },
        { id: 'chat', label: 'Chat', icon: <Chat /> },
      ]
    : [
        { id: 'us', label: 'Us', icon: <Heart /> },
        { id: 'notes', label: 'Her notes', icon: <Notes /> },
        { id: 'goals', label: 'Goals', icon: <Check /> },
        { id: 'dates', label: 'Dates', icon: <Calendar /> },
        { id: 'focus', label: 'Focus', icon: <Timer /> },
        { id: 'chat', label: 'Chat', icon: <Chat /> },
      ]

  const fromLink = new URLSearchParams(location.search).get('tab') as Tab | null
  const [tab, setTab] = useState<Tab>(fromLink && tabs.some((t) => t.id === fromLink) ? fromLink : 'us')
  const [settings, setSettings] = useState(false)
  const [chatSeen, setChatSeen] = useState(() => localStorage.getItem(CHAT_SEEN) ?? '')

  const cid = me.couple_id!
  const [lastMsg] = useLive<Message>('messages', cid, () =>
    supabase.from('messages').select('id,user_id,body,created_at').neq('user_id', me.id).order('created_at', { ascending: false }).limit(1))
  const [openNotes] = useLive<Aspect>('aspects', cid, () =>
    supabase.from('aspects').select('id').is('answer', null), [])
  const [calls] = useLive<Attention>('attention', cid, () =>
    supabase.from('attention').select('id').eq('day', today()).eq('acked', false).neq('user_id', me.id))

  useEffect(() => {
    if (tab === 'chat') { const now = new Date().toISOString(); localStorage.setItem(CHAT_SEEN, now); setChatSeen(now) }
  }, [tab, lastMsg])
  // Clean ?tab= from the address after a notification opened the app.
  useEffect(() => { if (fromLink) history.replaceState(null, '', location.pathname) }, [fromLink])

  const dot: Partial<Record<Tab, boolean>> = {
    chat: Boolean(lastMsg[0] && lastMsg[0].created_at > chatSeen && tab !== 'chat'),
    notes: !isHer && openNotes.length > 0,
    us: calls.length > 0 && tab !== 'us',
  }

  if (settings) return <><Settings onClose={() => setSettings(false)} /><Toasts tab={tab} go={(t) => { setSettings(false); setTab(t) }} /></>

  return (
    <div className="app">
      <header className="top">
        {isHer ? <Bunny /> : <Kitty />}
        <div className="title">
          <p className="h brand">Strawbunny</p>
          <p className="sub">Hi {me.name || 'you'}, {prettyDay()}{partner ? '' : ' · waiting for your partner'}</p>
        </div>
        <button className="icon-btn" aria-label="Settings" onClick={() => setSettings(true)}><Gear /></button>
      </header>

      {tab === 'us' && <Us go={setTab} />}
      {tab === 'checkin' && <Checkin />}
      {tab === 'notes' && <HerNotes />}
      {tab === 'goals' && <Goals />}
      {tab === 'cycle' && <Cycle />}
      {tab === 'dates' && <Dates />}
      {tab === 'focus' && <Focus />}
      {tab === 'chat' && <ChatScreen />}
      <Toasts tab={tab} go={setTab} />

      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            {t.icon}{t.label}
            {dot[t.id] && <span className="dot" aria-label="new" />}
          </button>
        ))}
      </nav>
    </div>
  )
}
