import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase, type Profile } from './supabase'

export type Couple = { me: Profile; partner: Profile | null; reloadProfiles: () => void }
export const CoupleCtx = createContext<Couple>(null as never)
export const useCouple = () => useContext(CoupleCtx)

let channelSeq = 0

/**
 * Loads rows with `load` and reloads them whenever anything in `table`
 * changes for this couple, on either phone.
 */
export function useLive<T>(
  table: string,
  coupleId: string | null | undefined,
  load: () => PromiseLike<{ data: unknown }>,
  deps: unknown[] = [],
): [T[], () => void, boolean] {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(() => {
    Promise.resolve(loadRef.current()).then(({ data }) => { setRows((data as T[] | null) ?? []); setLoading(false) })
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reload, [reload, ...deps])

  useEffect(() => {
    if (!coupleId) return
    const ch = supabase
      .channel(`${table}-${coupleId}-${++channelSeq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` }, reload)
      .subscribe()
    // Catch up when the app comes back to the front (iPhone pauses it in the background).
    const onVisible = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVisible) }
  }, [table, coupleId, reload])

  return [rows, reload, loading]
}
