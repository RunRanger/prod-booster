/** So lange darf niemand tippen, bis die Seite neu lädt. */
export const RELOAD_AFTER = 5 * 60_000

const INPUTS = ['pointerdown', 'keydown', 'wheel'] as const

/** Lädt die Seite nach fünf Minuten ohne Eingabe neu, damit ein Dauergerät neue Versionen bekommt. */
export function reloadWhenIdle() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let inputs = 0

  const restart = () => {
    clearTimeout(timer)
    timer = setTimeout(reload, RELOAD_AFTER)
  }

  async function reload() {
    const before = inputs
    // Eine offene Kochanleitung oder ein läutender Alarm soll stehen bleiben.
    const busy = () => inputs !== before || document.querySelector('dialog[open]') !== null
    // Ohne Verbindung bliebe nach dem Neuladen nur die Fehlerseite des Browsers.
    if (!busy() && (await isReachable()) && !busy()) location.reload()
    else if (inputs === before) restart()
  }

  for (const type of INPUTS) {
    window.addEventListener(type, () => {
      inputs++
      restart()
    }, { capture: true, passive: true })
  }
  restart()
}

async function isReachable(): Promise<boolean> {
  try {
    const response = await fetch(location.href, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    return response.ok
  } catch {
    return false
  }
}
