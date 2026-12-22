import { type FormEvent, useState } from 'react'
import { dayMonth, weekday } from '../../shared/dates.ts'
import { formatIngredient } from '../../shared/ingredients.ts'
import { createMeal, type SuggestedMeal, suggestMeals } from '../common/api.ts'
import { attempt } from '../common/live.ts'
import { Dialog } from './Dialog.tsx'

const WISHES_KEY = 'prod-booster.wishes'

/** Vorschläge kommen erst in den Plan, wenn man sie einzeln übernimmt. */
export function SuggestDialog({ date, onPlanned, onClose }: {
  date: string
  onPlanned: () => void
  onClose: () => void
}) {
  // Vorlieben wiederholen sich, deshalb bleiben die letzten Wünsche stehen.
  const [wishes, setWishes] = useState(() => localStorage.getItem(WISHES_KEY) ?? '')
  const [meals, setMeals] = useState<SuggestedMeal[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    localStorage.setItem(WISHES_KEY, wishes)
    setBusy(true)
    setError(null)
    try {
      setMeals(
        await suggestMeals({
          wishes,
          servings: Number(form.get('servings')),
          maxMinutes: Number(form.get('minutes')) || null,
        }),
      )
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <Dialog title="Gerichte vorschlagen" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          Wünsche
          <textarea
            value={wishes}
            rows={3}
            maxLength={500}
            placeholder="z. B. vegetarisch, ohne Nüsse, Kürbis ist noch da"
            onChange={(event) => setWishes(event.target.value)}
          />
        </label>
        <div className="pair">
          <label className="field">
            Portionen
            <input name="servings" type="number" min={1} max={20} defaultValue={2} required />
          </label>
          <label className="field">
            Zubereitung
            <select name="minutes" defaultValue="">
              <option value="">Egal</option>
              <option value="20">Bis 20 Minuten</option>
              <option value="45">Bis 45 Minuten</option>
            </select>
          </label>
        </div>
        <p className="muted">Nur diese Angaben gehen an den KI-Anbieter. Prüfe Zutaten bei Allergien selbst.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? 'Vorschläge werden geladen …' : meals ? 'Neue Vorschläge' : 'Vorschlagen'}
        </button>
      </form>
      {!busy && meals?.map((meal, i) => <Suggestion key={`${i} ${meal.name}`} meal={meal} date={date} onPlanned={onPlanned} />)}
    </Dialog>
  )
}

function Suggestion({ meal, date, onPlanned }: { meal: SuggestedMeal; date: string; onPlanned: () => void }) {
  const [planned, setPlanned] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function plan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const day = String(form.get('date'))
    setBusy(true)
    const ok = await attempt(() =>
      createMeal({ name: meal.name, date: day, time: String(form.get('time')), ingredients: meal.ingredients }),
    )
    setBusy(false)
    if (ok) {
      setPlanned(day)
      onPlanned()
    }
  }

  return (
    <article className="suggestion meals">
      <h3>{meal.name}</h3>
      <p>
        {meal.description} {meal.minutes > 0 && <span className="muted">{meal.minutes} Minuten</span>}
      </p>
      <p className="muted">{meal.ingredients.map(formatIngredient).join(', ')}</p>
      {planned ? (
        <p role="status">Eingeplant für {weekday(planned)}, {dayMonth(planned)}.</p>
      ) : (
        <form className="row" onSubmit={plan}>
          <input name="date" type="date" aria-label="Tag" defaultValue={date} required />
          <input name="time" type="time" aria-label="Uhrzeit" defaultValue="18:00" required />
          <button className="button" disabled={busy}>Einplanen</button>
        </form>
      )}
    </article>
  )
}
