export type Theme = 'light' | 'dark'
const KEY = 'sb-theme'

export const getTheme = (): Theme => (localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light')

export function applyTheme(t: Theme = getTheme()) {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0B0709' : '#FFF4F6')
}

export function setTheme(t: Theme) {
  localStorage.setItem(KEY, t)
  applyTheme(t)
}
