import { supabase } from './supabase'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && Boolean(VAPID)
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
export async function enablePush(userId: string): Promise<string | null> {
  if (!pushSupported()) return 'Notifications need the app added to your Home Screen first.'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'Notifications are turned off. You can allow them in iPhone Settings > Strawbunny.'
  const reg = (await registerSW()) ?? (await navigator.serviceWorker.ready)
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID!) }))
  const json = sub.toJSON()
  const { error } = await supabase.from('push_subs').upsert({ endpoint: json.endpoint!, user_id: userId, sub: json })
  return error ? error.message : null
}

export async function pushEnabled() {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  return Boolean(await reg?.pushManager.getSubscription())
}
