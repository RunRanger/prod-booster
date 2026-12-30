import { useState, useSyncExternalStore } from 'react'
import { toIso } from '../../shared/dates.ts'
import { describeExpiring, leftAfter, toUseUp, usedUpBy } from '../../shared/expiry.ts'
import { formatIngredient, parseIngredients } from '../../shared/ingredients.ts'
import type { Meal, MealPreset, StockItem } from '../../shared/types.ts'
import { createMeal, deleteMeal, mealsBetween, stock, updateMeal } from '../common/api.ts'
import { useLive, useNow } from '../common/live.ts'
import { LikeButton, usePresets } from '../common/presets.tsx'
import { RecipeButton } from '../common/recipe.tsx'
import { type DialogProps, FormDialog, save } from './Dialog.tsx'
import { Suggest } from './Suggest.tsx'

/** Dieselbe Grenze wie in planung.css */
const wideScreen = matchMedia('(min-width: 900px)')
const useWideScreen = () =>
  useSyncExternalStore(
    (listener) => {
      wideScreen.addEventListener('change', listener)
      return () => wideScreen.removeEventListener('change', listener)
    },
    () => wideScreen.matches,
  )

type Pane = 'dish' | 'presets' | 'suggest'
const LABELS: Record<Pane, string> = { dish: 'Gericht', presets: 'Presets', suggest: 'Vorschläge' }

/** Am Desktop steht die Auswahl neben dem Gericht, auf dem Handy wechselt man zwischen beidem. */
export function MealDialog({ meal, date, onSaved, onClose }: DialogProps & { meal: Meal | null; date: string }) {
  const [name, setName] = useState(meal?.name ?? '')
  const [ingredients, setIngredients] = useState(meal?.ingredients.map(formatIngredient).join('\n') ?? '')
  const [instructions, setInstructions] = useState(meal?.instructions ?? '')
  const [day, setDay] = useState(meal?.date ?? date)
  const [time, setTime] = useState(meal?.time ?? '12:00')
  const [picked, setPicked] = useState<Pane>('dish')
  const wide = useWideScreen()
  const presets = usePresets()
  const { data: inStock } = useLive(stock())
  const today = toIso(useNow())
  // Ein geleertes Datumsfeld darf keine ungültige Abfrage auslösen.
  const { data: planned } = useLive(mealsBetween(today, day || today))
  // Was eine frühere Mahlzeit schon verbraucht, steht für diese nicht mehr an. Abgehakte sind bereits abgezogen.
  const usedBefore = planned
    ?.filter((m) => m.id !== meal?.id && !m.done && `${m.date} ${m.time}` < `${day} ${time}`)
    .flatMap((m) => m.ingredients)
  const expiring = inStock && usedBefore ? toUseUp(leftAfter(inStock, usedBefore), day) : []
  const pane = wide && picked === 'dish' ? 'presets' : picked
  const panes: Pane[] = wide ? ['presets', 'suggest'] : ['dish', 'presets', 'suggest']

  function fill(dish: Pick<Meal, 'name' | 'ingredients' | 'instructions'>) {
    setName(dish.name)
    setIngredients(dish.ingredients.map(formatIngredient).join('\n'))
    setInstructions(dish.instructions)
    if (!wide) setPicked('dish')
  }

  const dish = { name, ingredients: parseIngredients(ingredients), instructions }
  const segments = (
    <div className="segments" role="group" aria-label="Ansicht">
      {panes.map((p) => (
        <button key={p} type="button" aria-pressed={pane === p} onClick={() => setPicked(p)}>{LABELS[p]}</button>
      ))}
    </div>
  )

  return (
    <FormDialog
      wide
      title={meal ? 'Mahlzeit bearbeiten' : 'Neue Mahlzeit'}
      onClose={onClose}
      onSave={() => {
        const input = {
          name: name.trim(),
          date: day,
          time,
          ingredients: parseIngredients(ingredients),
          instructions: instructions.trim(),
        }
        return save(() => (meal ? updateMeal(meal.id, input) : createMeal(input)), onSaved)
      }}
      onDelete={meal ? () => save(() => deleteMeal(meal.id), onSaved) : undefined}
    >
      {!wide && segments}
      <div className="meal-columns">
        {/* Fehlt beim Speichern der Name, muss sein Feld zu sehen sein. */}
        <div className="dish" hidden={!wide && pane !== 'dish'} onInvalid={() => setPicked('dish')}>
          <label className="field">
            Mahlzeit
            <input
              value={name}
              maxLength={200}
              pattern=".*\S.*"
              required
              autoFocus={!meal}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <div className="pair">
            <label className="field">
              Tag
              <input type="date" value={day} required onChange={(event) => setDay(event.target.value)} />
            </label>
            <label className="field">
              Uhrzeit
              <input type="time" value={time} required onChange={(event) => setTime(event.target.value)} />
            </label>
          </div>
          {expiring.length > 0 && (
            <p className="expiring">
              <strong>Läuft bald ab:</strong> {expiring.map(describeExpiring).join(' · ')}
            </p>
          )}
          <label className="field grow">
            Zutaten, eine pro Zeile
            <textarea
              placeholder={'500 g Mehl\n2 Eier\nSalz'}
              value={ingredients}
              onChange={(event) => setIngredients(event.target.value)}
            />
          </label>
          <div className="row">
            <RecipeButton recipe={dish} onChange={setInstructions} />
            <LikeButton meal={dish} live={presets} showLabel />
          </div>
        </div>
        <div className="helpers" hidden={!wide && pane === 'dish'}>
          {wide && segments}
          <PresetPicker hidden={pane !== 'presets'} presets={presets.data} expiring={expiring} onPick={fill} />
          <Suggest hidden={pane !== 'suggest'} expiring={expiring} onPick={fill} />
        </div>
      </div>
    </FormDialog>
  )
}

function PresetPicker({ hidden, presets, expiring, onPick }: {
  hidden: boolean
  presets: MealPreset[] | undefined
  expiring: StockItem[]
  onPick: (preset: MealPreset) => void
}) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  // Presets, die bald Ablaufendes verbrauchen, stehen oben.
  const found = presets
    ?.filter((preset) =>
      [preset.name, ...preset.ingredients.map((i) => i.name)].some((word) => word.toLowerCase().includes(term)),
    )
    .map((preset) => ({ ...preset, usesUp: usedUpBy(preset.ingredients, expiring) }))
    .sort((a, b) => b.usesUp.length - a.usesUp.length)
  return (
    <section className="helper" hidden={hidden} aria-label="Preset wählen">
      {presets?.length === 0 && (
        <p className="empty">Noch keine Presets. Mit dem Herz merkst du dir ein Gericht für das nächste Mal.</p>
      )}
      {Boolean(presets?.length) && (
        <input
          type="search"
          aria-label="Presets durchsuchen"
          placeholder="Name oder Zutat suchen"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Enter würde sonst die Mahlzeit speichern.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      )}
      {Boolean(presets?.length) && found?.length === 0 && <p className="empty">Kein Preset passt dazu.</p>}
      {found?.map((preset) => (
        <button key={preset.id} type="button" className="pick" onClick={() => onPick(preset)}>
          <strong>{preset.name}</strong>
          <span className="muted">{preset.ingredients.map((i) => i.name).join(', ') || 'Ohne Zutaten'}</span>
          {preset.usesUp.length > 0 && (
            <span className="uses-up">Verbraucht {preset.usesUp.map((item) => item.name).join(', ')}</span>
          )}
        </button>
      ))}
    </section>
  )
}
