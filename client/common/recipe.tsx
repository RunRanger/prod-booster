import { useEffect, useRef, useState } from 'react'
import { formatIngredient } from '../../shared/ingredients.ts'
import type { Ingredient } from '../../shared/types.ts'
import './recipe.css'
import { Icon } from './ui.tsx'

interface Recipe {
  name: string
  ingredients: Ingredient[]
  /** Ein Schritt pro Zeile */
  instructions: string
}

/** Knopf, der die Kochanleitung als Popup öffnet. Mit `onChange` lässt sie sich dort auch schreiben. */
export function RecipeButton({ recipe, onChange }: { recipe: Recipe; onChange?: (instructions: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!recipe.instructions && !onChange) return null
  return (
    <>
      <button type="button" className="button recipe-button" onClick={() => setOpen(true)}>
        <Icon name="book" /> {recipe.instructions ? 'Kochanleitung' : 'Kochanleitung schreiben'}
      </button>
      {open && <RecipeDialog recipe={recipe} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  )
}

function RecipeDialog({ recipe, onChange, onClose }: {
  recipe: Recipe
  onChange?: (instructions: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState(!recipe.instructions)
  const steps = recipe.instructions.split('\n').filter((step) => step.trim())

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="recipe"
      aria-labelledby="recipe-title"
      onCancel={(event) => {
        // Ein Mahlzeiten-Dialog darunter soll offen bleiben.
        event.stopPropagation()
        event.preventDefault()
        onClose()
      }}
    >
      <div className="recipe-head">
        <h2 id="recipe-title">{recipe.name.trim() || 'Kochanleitung'}</h2>
        <button type="button" className="button quiet square" aria-label="Kochanleitung schließen" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {recipe.ingredients.length > 0 && (
        <p className="muted">{recipe.ingredients.map(formatIngredient).join(' · ')}</p>
      )}
      {editing ? (
        <label className="field">
          Schritte, einer pro Zeile
          <textarea
            rows={9}
            autoFocus
            maxLength={5000}
            value={recipe.instructions}
            onChange={(event) => onChange?.(event.target.value)}
          />
        </label>
      ) : (
        <ol>{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
      )}
      <div className="recipe-foot">
        {onChange && !editing && (
          <button type="button" className="button" onClick={() => setEditing(true)}>Bearbeiten</button>
        )}
        <button type="button" className="button primary" onClick={onClose}>Fertig</button>
      </div>
    </dialog>
  )
}
