import { useEffect, useState } from 'react'

const STORAGE_KEY = 'prod-booster.theme'
const THEMES = ['auto', 'light', 'dark'] as const
type Theme = (typeof THEMES)[number]

const LABELS: Record<Theme, string> = { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' }
const ICONS: Record<Theme, string> = {
  auto: 'M12 4a8 8 0 0 1 0 16',
  light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  dark: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
}

function savedTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY)
  return THEMES.find((theme) => theme === saved) ?? 'auto'
}

/** Beim Laden setzt das kleine Skript im <head> dasselbe Attribut, damit nichts aufblitzt. */
function apply(theme: Theme) {
  if (theme === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}

/** Wechselt zwischen Geräteeinstellung, hell und dunkel. Die Wahl gilt für alle Bereiche auf diesem Gerät. */
export function ThemeButton() {
  const [theme, setTheme] = useState(savedTheme)

  useEffect(() => apply(theme), [theme])
  useEffect(() => {
    const sync = () => setTheme(savedTheme())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function next() {
    const following = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]
    localStorage.setItem(STORAGE_KEY, following)
    setTheme(following)
  }

  return (
    <button type="button" className="button quiet theme" aria-label={`Farbschema: ${LABELS[theme]}`} onClick={next}>
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[theme]} />
        {theme === 'auto' && <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />}
      </svg>
      <span className="theme-label">{LABELS[theme]}</span>
    </button>
  )
}
