import { useState } from 'react'
import { describeExpiring, usedUpBy } from '../../shared/expiry.ts'
import { formatIngredient } from '../../shared/ingredients.ts'
import type { StockItem } from '../../shared/types.ts'
import { settings, type SuggestedMeal, suggestMeals } from '../common/api.ts'
import { useLive } from '../common/live.ts'
import { RecipeButton } from '../common/recipe.tsx'
import { Check } from '../common/ui.tsx'

const PACES = [
  { label: 'Schnell', maxMinutes: 20 },
  { label: 'Normal', maxMinutes: 45 },
]

const STORAGE_KEY = 'prod-booster.use-up'

/** Steht im Formular einer Mahlzeit. Ein Vorschlag füllt nur die Felder aus, gespeichert wird dort. */
export function Suggest({ hidden, expiring, onPick }: {
  hidden: boolean
  /** Artikel, die kurz nach dem Tag der Mahlzeit ablaufen */
  expiring: StockItem[]
  onPick: (meal: SuggestedMeal) => void
}) {
  const { data: basis } = useLive(settings())
  const [maxMinutes, setMaxMinutes] = useState(45)
  const [useUp, setUseUp] = useState(() => localStorage.getItem(STORAGE_KEY) !== 'off')
  const [wishes, setWishes] = useState('')
  const [meals, setMeals] = useState<SuggestedMeal[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    if (!basis) return
    setBusy(true)
    setError(null)
    try {
      setMeals(
        await suggestMeals({
          rules: basis.foodRules,
          servings: basis.servings,
          wishes,
          maxMinutes,
          useUp: useUp ? expiring.map(describeExpiring) : [],
        }),
      )
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <section className="helper" hidden={hidden} aria-label="Gericht vorschlagen">
      <div className="choice" role="group" aria-label="Zubereitung">
        {PACES.map((pace) => (
          <button
            key={pace.label}
            type="button"
            aria-pressed={maxMinutes === pace.maxMinutes}
            onClick={() => setMaxMinutes(pace.maxMinutes)}
          >
            {pace.label} <small>bis {pace.maxMinutes} Min.</small>
          </button>
        ))}
      </div>
      <label className="field">
        Wünsche für dieses Gericht
        <textarea
          value={wishes}
          rows={2}
          maxLength={500}
          placeholder="z. B. mit Hähnchen, Brokkoli ist noch da"
          onChange={(event) => setWishes(event.target.value)}
        />
      </label>
      {expiring.length > 0 && (
        <Check
          kind="choice"
          checked={useUp}
          onChange={(checked) => {
            setUseUp(checked)
            localStorage.setItem(STORAGE_KEY, checked ? 'on' : 'off')
          }}
        >
          Bald Ablaufendes verwenden: {expiring.map((item) => item.name).join(', ')}
        </Check>
      )}
      <p className="muted">
        {basis?.foodRules
          ? `Gilt immer: ${basis.foodRules.split('\n').filter(Boolean).join(' · ')}`
          : 'In den Einstellungen kannst du festlegen, was bei jedem Gericht gelten soll.'}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="button primary" disabled={busy || !basis} onClick={load}>
        {busy ? 'Vorschläge werden geladen …' : meals.length ? 'Neue Vorschläge' : 'Vorschläge holen'}
      </button>
      {!busy &&
        meals.map((meal, i) => (
          <article key={`${i} ${meal.name}`} className="suggestion">
            <h3>{meal.name}</h3>
            <p>{meal.description}</p>
            <p className="facts">
              {[
                meal.minutes && `${meal.minutes} Min.`,
                meal.calories && `ca. ${meal.calories} kcal`,
                meal.protein && `ca. ${meal.protein} g Eiweiß pro Portion`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="muted">{meal.ingredients.map(formatIngredient).join(', ')}</p>
            {usedUpBy(meal.ingredients, expiring).length > 0 && (
              <p className="uses-up">
                Verbraucht {usedUpBy(meal.ingredients, expiring).map((item) => item.name).join(', ')}
              </p>
            )}
            <div className="row">
              <button type="button" className="button" onClick={() => onPick(meal)}>Übernehmen</button>
              <RecipeButton recipe={meal} />
            </div>
          </article>
        ))}
    </section>
  )
}
