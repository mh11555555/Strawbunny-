import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
export const supabase = createClient(url || 'http://localhost', key || 'missing')

export type Role = 'her' | 'him'
export type Status = 'free' | 'busy' | 'maybe'

export type Profile = {
  id: string
  couple_id: string | null
  name: string
  role: Role
  status: Status
  status_note: string
  mood: string
  moods: string[]
  focus_until: string | null
  focus_label: string
  feelings: string[]
  share_cycle: boolean
  cycle_length: number
  period_length: number
  updated_at: string
}
export type DayBlock = { id: string; couple_id: string; user_id: string; day: string; start_time: string; end_time: string; kind: Status; note: string }
export type Attention = { id: string; couple_id: string; user_id: string; day: string; time_label: string; note: string; acked: boolean; created_at: string }
export type PeriodStart = { id: string; user_id: string; start_date: string }
export type Aspect = { id: string; checkin_id: string; kind: string; text: string; answer: 'yes' | 'no' | null; reason: string; answered_at: string | null; created_at: string }
export type Goal = { id: string; user_id: string; scope: 'day' | 'month'; period: string; title: string; done: boolean; created_at: string }
export type Plan = { id: string; couple_id: string; user_id: string; kind: 'date' | 'study'; day: string; start_time: string | null; end_time: string | null; title: string; notes: string; joined: boolean; created_at: string }
export type FocusSession = { id: string; user_id: string; started_at: string; minutes: number; label: string; pure: boolean; created_at: string }
export type Message = { id: string; user_id: string; body: string; created_at: string }

/** Call one of our server functions as the signed-in person. */
export async function callFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let msg = error.message
    try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg } catch { /* keep msg */ }
    throw new Error(msg)
  }
  return data as T
}

/** Ping the partner's phone. Never blocks or fails the action that triggered it. */
export function notifyPartner(title: string, body: string, url = './') {
  callFn('notify', { title, body, url }).catch(() => {})
}
