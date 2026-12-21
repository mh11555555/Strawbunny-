const pad = (n: number) => String(n).padStart(2, '0')

/** Local date as YYYY-MM-DD. */
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => ymd()
export const monthStart = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addMonths = (s: string, n: number) => { const d = parseYmd(s); return monthStart(new Date(d.getFullYear(), d.getMonth() + n, 1)) }
export const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
export const shortDay = (s: string) => parseYmd(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
export const daysBetween = (a: string, b: string) => Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86400000)

export const prettyDay = (d = new Date()) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
export const prettyMonth = (s: string) => parseYmd(s).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
export const hm = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export const isLastDaysOfMonth = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() < 3 }

export type CycleInfo = {
  day: number
  length: number
  phase: 'Period' | 'After period' | 'Fertile days' | 'Second half' | 'PMS days' | 'Late'
  nextIn: number
  tipForHim: string
  tipForHer: string
}

/** Where she is in her cycle, from the dates her periods started. */
export function cycleInfo(starts: string[], defaultLength: number, periodLength: number): CycleInfo | null {
  const t = today()
  const past = starts.filter((s) => s <= t).sort()
  if (!past.length) return null
  // Average of her last few cycles if we have them, else her setting.
  const gaps = past.slice(-7).map((s, i, a) => (i ? daysBetween(a[i - 1], s) : 0)).slice(1).filter((g) => g >= 18 && g <= 45)
  const length = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : defaultLength
  const day = daysBetween(past[past.length - 1], t) + 1
  const ovulation = length - 14
  let phase: CycleInfo['phase']
  if (day > length) phase = 'Late'
  else if (day <= periodLength) phase = 'Period'
  else if (day < ovulation - 2) phase = 'After period'
  else if (day <= ovulation + 1) phase = 'Fertile days'
  else if (day > length - 5) phase = 'PMS days'
  else phase = 'Second half'
  const tips: Record<CycleInfo['phase'], [string, string]> = {
    'Period': ['Warm drinks, snacks, cuddles and extra patience go a long way.', 'Be gentle with yourself. Heating pad and comfort food are allowed.'],
    'After period': ['Her energy is usually coming back: a good time for plans and dates.', 'Energy usually comes back now. Nice time to try something new.'],
    'Fertile days': ['She may feel extra social and confident these days.', 'You may feel extra confident and social these days.'],
    'Second half': ['Things may slow down a bit. Cozy nights in are a win.', 'Energy can dip a little. Rest counts as productive.'],
    'PMS days': ['Moods can swing before her period. Be soft, don\'t take it personally.', 'PMS days: moods can swing. Snacks and naps are self-care.'],
    'Late': ['Her period is later than usual. Be there for her and check in kindly.', 'Your period is later than usual. If you\'re worried, talk to him or a doctor.'],
  }
  return { day, length, phase, nextIn: Math.max(0, length - day + 1), tipForHim: tips[phase][0], tipForHer: tips[phase][1] }
}
