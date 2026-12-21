import { callFn, supabase } from './supabase'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export async function registerSW() {
  if (!('serviceWorker' in navigator)) return null
  try { return await navigator.serviceWorker.register('./sw.js') } catch { return null }
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Ask for permission and save this phone so the partner can ping it. */
export async function enablePush(userId: string, fresh = false): Promise<string | null> {
  if (!pushSupported()) return 'Notifications need the app added to your Home Screen first.'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'Notifications are turned off. You can allow them in iPhone Settings > Strawbunny.'
  const { publicKey } = await callFn<{ publicKey: string }>('notify', { key: true })
  if (!publicKey) return 'Notifications are not set up on the server yet.'
  const reg = (await registerSW()) ?? (await navigator.serviceWorker.ready)
  // "Reconnect": throw away this phone's old link and make a new one.
  if (fresh) await (await reg.pushManager.getSubscription())?.unsubscribe()
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  const json = sub.toJSON()
  const { error } = await supabase.from('push_subs').upsert({ endpoint: json.endpoint!, user_id: userId, sub: json })
  return error ? `Could not save this phone: ${error.message}` : null
}

export type PushResult = { phones: number; sent: number; errors: string[] }

/** Sends a test notification to my own phone(s) and explains what happened. */
export async function sendTest(): Promise<string> {
  try {
    const r = await callFn<PushResult>('notify', { test: true })
    if (!r.phones) return 'The server has no phone saved for you. Tap "Turn on notifications" first.'
    if (r.sent && !r.errors.length) return `Sent! It should pop up in a few seconds. If it doesn't, check iPhone Settings > Notifications > Strawbunny, and that Focus / Do Not Disturb is off.`
    return `Sent to ${r.sent} of ${r.phones} phone${r.phones > 1 ? 's' : ''}. Problem: ${r.errors.join(' · ')}`
  } catch (e) {
    return `The server said: ${(e as Error).message}`
  }
}

export async function pushEnabled() {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  return Boolean(await reg?.pushManager.getSubscription())
}
