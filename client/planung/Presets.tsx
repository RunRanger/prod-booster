import { useState } from 'react'
import { formatIngredient, parseIngredients } from '../../shared/ingredients.ts'
import type { MealPreset } from '../../shared/types.ts'
import { createPreset, deletePreset, updatePreset } from '../common/api.ts'
import { attempt } from '../common/live.ts'
import { findPreset, usePresets } from '../common/presets.tsx'
import { Icon } from '../common/ui.tsx'
import { FormDialog } from './Dialog.tsx'

export function Presets() {
  const live = usePresets()
  const [editing, setEditing] = useState<MealPreset | 'new' | null>(null)
  if (!live.data) return null

  return (
    <div className="lists">
      <div className="row">
        <h2>Presets</h2>
        <span className="spacer" />
        <button className="button primary" onClick={() => setEditing('new')}>
          <Icon name="plus" /> Neues Preset
        </button>
      </div>
      {live.data.length === 0 && (
        <p className="empty">Noch keine Presets. Lege eins an oder tippe bei einer Mahlzeit auf das Herz.</p>
      )}
      <ul className="stack">
        {live.data.map((preset) => (
          <li key={preset.id}>
            <button className="card preset" onClick={() => setEditing(preset)}>
              <strong>{preset.name}</strong>
              <span className="muted">{preset.ingredients.map((i) => i.name).join(', ') || 'Ohne Zutaten'}</span>
            </button>
          </li>
        ))}
      </ul>
      {editing && (
        <PresetDialog
          preset={editing === 'new' ? null : editing}
          all={live.data}
          onSaved={live.refresh}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function PresetDialog({ preset, all, onSaved, onClose }: {
  preset: MealPreset | null
  all: MealPreset[]
  onSaved: () => void
  onClose: () => void
}) {
  const [duplicate, setDuplicate] = useState(false)

  async function save(action: () => Promise<unknown>) {
    const ok = await attempt(action)
    if (ok) onSaved()
    return ok
  }

  return (
    <FormDialog
      title={preset ? 'Preset bearbeiten' : 'Neues Preset'}
      onClose={onClose}
      onSave={async (form) => {
        const input = {
          name: String(form.get('name')).trim(),
          ingredients: parseIngredients(String(form.get('ingredients'))),
        }
        const existing = findPreset(all, input.name)
        if (existing && existing.id !== preset?.id) {
          setDuplicate(true)
          return false
        }
        return save(() => (preset ? updatePreset(preset.id, input) : createPreset(input)))
      }}
      onDelete={preset ? () => save(() => deletePreset(preset.id)) : undefined}
    >
      <label className="field">
        Mahlzeit
        <input
          name="name"
          defaultValue={preset?.name}
          maxLength={200}
          pattern=".*\S.*"
          required
          autoFocus={!preset}
          onChange={() => setDuplicate(false)}
        />
      </label>
      {duplicate && <p className="error" role="alert">Ein Preset mit diesem Namen gibt es schon.</p>}
      <label className="field">
        Zutaten, eine pro Zeile
        <textarea
          name="ingredients"
          rows={7}
          placeholder={'500 g Mehl\n2 Eier\nSalz'}
          defaultValue={preset?.ingredients.map(formatIngredient).join('\n')}
        />
      </label>
    </FormDialog>
  )
}
