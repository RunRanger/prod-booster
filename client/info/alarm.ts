import { at } from '../../shared/dates.ts'
import type { Meal } from '../../shared/types.ts'

/** So lange läuten Ton und Popup ab der eingetragenen Uhrzeit. */
export const RING_FOR = 60_000

const startOf = (meal: Meal) => at(meal.date, meal.time).getTime()
export const alarmKey = (meal: Meal) => `${meal.date}T${meal.time}#${meal.id}`

/** Mahlzeiten, für die es jetzt läutet. Abhaken oder Schließen beendet das. */
export function ringing(meals: Meal[], now: number, dismissed: string[]): Meal[] {
  return meals.filter((meal) => {
    const start = startOf(meal)
    return !meal.done && now >= start && now < start + RING_FOR && !dismissed.includes(alarmKey(meal))
  })
}

/** Nächster Zeitpunkt, zu dem ein Alarm beginnt oder endet. */
export function nextChange(meals: Meal[], now: number): number {
  const times = meals.flatMap((meal) => [startOf(meal), startOf(meal) + RING_FOR]).filter((time) => time > now)
  return Math.min(...times)
}

const LOOP_SECONDS = 2
const NOTES = [
  { start: 0, frequency: 660 },
  { start: 0.35, frequency: 880 },
]

/**
 * Spielt einen Gong in Schleife, bis die zurückgegebene Funktion aufgerufen wird.
 * Der Ton wird einmal berechnet und die Audioausgabe danach ganz geschlossen, damit ein Raspberry Pi wenig zu tun hat.
 */
export function playChime(onBlocked: (blocked: boolean) => void): () => void {
  const context = new AudioContext()
  const { sampleRate } = context
  const buffer = context.createBuffer(1, sampleRate * LOOP_SECONDS, sampleRate)
  const samples = buffer.getChannelData(0)
  for (const { start, frequency } of NOTES) {
    for (let i = Math.round(start * sampleRate); i < samples.length; i++) {
      const t = i / sampleRate - start
      // Kurzes Einschwingen gegen Knacken, dann ausklingen wie eine Glocke
      samples[i] += 0.4 * Math.min(1, t / 0.01) * Math.exp(-4 * t) * Math.sin(2 * Math.PI * frequency * t)
    }
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.connect(context.destination)
  source.start()

  // Ohne vorherigen Tipp auf die Seite sperren Browser den Ton. Jeder Tipp versucht es erneut.
  const report = () => context.state !== 'closed' && onBlocked(context.state !== 'running')
  const resume = () => void context.resume()
  context.addEventListener('statechange', report)
  document.addEventListener('pointerdown', resume)
  // Der Start dauert einen Moment; vorher wäre „gesperrt“ falsch.
  const timer = setTimeout(report, 1000)

  return () => {
    clearTimeout(timer)
    context.removeEventListener('statechange', report)
    document.removeEventListener('pointerdown', resume)
    void context.close()
  }
}
