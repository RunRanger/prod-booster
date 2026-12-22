import { useState } from 'react'
import type { MealPreset } from '../../shared/types.ts'
import { createPreset, deletePreset, presets } from './api.ts'
import { useLive } from './live.ts'

const normalize = (name: string) => name.trim().toLowerCase()

export const findPreset = (all: MealPreset[] | undefined, name: string) =>
  all?.find((preset) => normalize(preset.name) === normalize(name))

export function usePresets() {
  const live = useLive(presets())
  return { ...live, data: live.data?.toSorted((a, b) => a.name.localeCompare(b.name, 'de')) }
}

/** Herz an einem Gericht: merkt es als Preset oder entfernt das gleichnamige Preset wieder. */
export function LikeButton({ meal, live, showLabel = false }: {
  meal: Omit<MealPreset, 'id'>
  live: ReturnType<typeof usePresets>
  showLabel?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const preset = findPreset(live.data, meal.name)
  const label = preset ? 'In den Presets' : 'Als Preset merken'

  async function toggle() {
    const name = meal.name.trim()
    setBusy(true)
    if (preset) {
      await live.mutate((all) => all.filter((p) => p.id !== preset.id), () => deletePreset(preset.id))
    } else {
      const added = { name, ingredients: meal.ingredients, instructions: meal.instructions }
      await live.mutate((all) => [...all, { id: 0, ...added }], () => createPreset(added))
      // Erst die neu geladenen Presets kennen die echte Id, die das Entfernen braucht.
      await live.refresh()
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      className="button quiet like"
      aria-pressed={Boolean(preset)}
      aria-label={`${meal.name.trim()}: ${label}`}
      disabled={busy || !live.data || !meal.name.trim()}
      onClick={toggle}
    >
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" />
      </svg>
      {showLabel && label}
    </button>
  )
}
