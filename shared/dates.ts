/** Kalendertage sind durchgehend Strings im Format YYYY-MM-DD in der Zeitzone des Geräts. */

const pad = (n: number) => String(n).padStart(2, '0')

export function toIso(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Zeitpunkt eines Kalendertags, ohne Uhrzeit um 0 Uhr. */
export function at(iso: string, time = '00:00'): Date {
  const [y, m, d] = iso.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h, min)
}

export function addDays(iso: string, days: number): string {
  const date = at(iso)
  date.setDate(date.getDate() + days)
  return toIso(date)
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -((at(iso).getDay() + 6) % 7))
}

export function dayRange(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i))
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('de-DE', options)
  return (iso: string) => formatter.format(at(iso))
}

export const weekday = format({ weekday: 'long' })
export const weekdayShort = format({ weekday: 'short' })
export const dayMonth = format({ day: 'numeric', month: 'long' })
export const dayMonthShort = format({ day: 'numeric', month: 'short' })

/** „Heute“, „Morgen“, „Gestern“ oder der Wochentag. */
export function relativeDay(iso: string, today: string): string {
  if (iso === today) return 'Heute'
  if (iso === addDays(today, 1)) return 'Morgen'
  if (iso === addDays(today, -1)) return 'Gestern'
  return weekday(iso)
}

/** Hinweis an Aufgaben, die an einem früheren Tag liegen geblieben sind. */
export const openSince = (iso: string, today: string): string =>
  `offen seit ${iso === addDays(today, -1) ? 'gestern' : dayMonth(iso)}`
