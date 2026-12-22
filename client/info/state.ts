import { addDays, at, toIso } from '../../shared/dates.ts'
import type { Meal } from '../../shared/types.ts'

/** `date: null` heißt „heute“ und wandert um Mitternacht mit. */
export type View =
  | { page: 'dashboard' }
  | { page: 'meals'; date: string | null }
  | { page: 'tasks'; date: string | null }

export interface InfoState {
  /** Seite, die zuletzt von Hand aufgerufen wurde */
  view: View
  /** Kalendertag, an dem `view` aufgerufen wurde */
  viewedOn: string
  /** Mahlzeiten, für die die Automatik schon ausgelöst hat oder weggeklickt wurde */
  handled: string[]
  /** Automatisch eingeblendete Tagesansicht; liegt über `view` */
  auto: { key: string; date: string } | null
}

const MINUTE = 60_000
export const SHOW_BEFORE = 30 * MINUTE
/** So lange nach Beginn der Mahlzeit bleibt die Tagesansicht stehen. */
export const SHOW_AFTER = 60 * MINUTE

/** Enthält Datum und Uhrzeit, damit eine verschobene Mahlzeit erneut auslöst. */
const keyOf = (meal: Meal) => `${meal.date}T${meal.time}#${meal.id}`

function isDue(meal: Meal, now: Date): boolean {
  const start = at(meal.date, meal.time).getTime()
  return now.getTime() >= start - SHOW_BEFORE && now.getTime() < start + SHOW_AFTER
}

export function initialState(now: Date): InfoState {
  return { view: { page: 'dashboard' }, viewedOn: toIso(now), handled: [], auto: null }
}

/** Angezeigte Seite: die Automatik hat Vorrang vor der zuletzt aufgerufenen Seite. */
export function currentView(state: InfoState, now: Date): View {
  if (state.auto) return { page: 'meals', date: state.auto.date }
  const { view } = state
  // Ein gestern ausgewählter Tag soll heute nicht mehr stehen bleiben.
  if (view.page !== 'dashboard' && view.date && state.viewedOn !== toIso(now)) return { ...view, date: null }
  return view
}

/** Navigation von Hand: schaltet die Automatik bis zur nächsten Mahlzeit ab. */
export function navigate(state: InfoState, view: View, now: Date, meals: Meal[]): InfoState {
  const due = meals.filter((meal) => isDue(meal, now)).map(keyOf)
  return {
    view,
    viewedOn: toIso(now),
    handled: [...new Set([...state.handled, ...due])],
    auto: null,
  }
}

/** Läuft regelmäßig und bei neuen Daten. Gibt ohne Änderung dasselbe Objekt zurück. */
export function tick(state: InfoState, now: Date, meals: Meal[]): InfoState {
  const due = meals.filter((meal) => isDue(meal, now))

  const next = due.find((meal) => !meal.done && !state.handled.includes(keyOf(meal)))
  if (next) {
    const yesterday = addDays(toIso(now), -1)
    return {
      ...state,
      handled: [...state.handled.filter((key) => key >= yesterday), ...due.map(keyOf)].filter(
        (key, i, all) => all.indexOf(key) === i,
      ),
      auto: { key: keyOf(next), date: next.date },
    }
  }

  const { auto } = state
  if (auto && !due.some((meal) => keyOf(meal) === auto.key)) return { ...state, auto: null }
  return state
}

const STORAGE_KEY = 'prod-booster.info'

export function loadState(now: Date): InfoState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as InfoState | null
    if (saved?.view && Array.isArray(saved.handled)) return saved
  } catch {
    // Unlesbarer Stand: von vorn beginnen.
  }
  return initialState(now)
}

export function saveState(state: InfoState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
