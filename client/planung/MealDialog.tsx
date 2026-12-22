import { useState, useSyncExternalStore } from 'react'
import { formatIngredient, parseIngredients } from '../../shared/ingredients.ts'
import type { Ingredient, Meal, MealPreset } from '../../shared/types.ts'
import { createMeal, deleteMeal, updateMeal } from '../common/api.ts'
import { LikeButton, usePresets } from '../common/presets.tsx'
import { type DialogProps, FormDialog, save, text } from './Dialog.tsx'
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
  const [picked, setPicked] = useState<Pane>('dish')
  const wide = useWideScreen()
  const presets = usePresets()
  const pane = wide && picked === 'dish' ? 'presets' : picked
  const panes: Pane[] = wide ? ['presets', 'suggest'] : ['dish', 'presets', 'suggest']

  function fill(dish: { name: string; ingredients: Ingredient[] }) {
    setName(dish.name)
    setIngredients(dish.ingredients.map(formatIngredient).join('\n'))
    if (!wide) setPicked('dish')
  }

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
      onSave={(form) => {
        const input = {
          name: name.trim(),
          date: text(form, 'date'),
          time: text(form, 'time'),
          ingredients: parseIngredients(ingredients),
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
              <input name="date" type="date" defaultValue={meal?.date ?? date} required />
            </label>
            <label className="field">
              Uhrzeit
              <input name="time" type="time" defaultValue={meal?.time ?? '12:00'} required />
            </label>
          </div>
          <label className="field grow">
            Zutaten, eine pro Zeile
            <textarea
              placeholder={'500 g Mehl\n2 Eier\nSalz'}
              value={ingredients}
              onChange={(event) => setIngredients(event.target.value)}
            />
          </label>
          <LikeButton meal={{ name, ingredients: parseIngredients(ingredients) }} live={presets} showLabel />
        </div>
        <div className="helpers" hidden={!wide && pane === 'dish'}>
          {wide && segments}
          <PresetPicker hidden={pane !== 'presets'} presets={presets.data} onPick={fill} />
          <Suggest hidden={pane !== 'suggest'} onPick={fill} />
        </div>
      </div>
    </FormDialog>
  )
}

function PresetPicker({ hidden, presets, onPick }: {
  hidden: boolean
  presets: MealPreset[] | undefined
  onPick: (preset: MealPreset) => void
}) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const found = presets?.filter((preset) =>
    [preset.name, ...preset.ingredients.map((i) => i.name)].some((word) => word.toLowerCase().includes(term)),
  )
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
        </button>
      ))}
    </section>
  )
}
