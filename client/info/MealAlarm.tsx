import { useEffect, useRef, useState } from 'react'
import type { Meal } from '../../shared/types.ts'
import { alarmKey, nextChange, playChime, ringing } from './alarm.ts'

/** Läutet zur Essenszeit eine Minute lang und zeigt dazu ein Popup zum Ausschalten. */
export function MealAlarm({ meals }: { meals: Meal[] }) {
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState<string[]>([])

  useEffect(() => {
    // Höchstens eine Minute am Stück, damit eine nachgestellte Uhr nicht stört.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(nextChange(meals, now) - Date.now(), 60_000))
    return () => clearTimeout(timer)
  }, [meals, now])

  const due = ringing(meals, now, dismissed)
  if (!due.length) return null
  return <Popup meals={due} onClose={() => setDismissed([...dismissed, ...due.map(alarmKey)])} />
}

function Popup({ meals, onClose }: { meals: Meal[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const stop = playChime(setBlocked)
    return () => {
      stop()
      element.close()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="alarm meals"
      aria-labelledby="alarm-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 id="alarm-title">Essenszeit</h2>
      {meals.map((meal) => (
        <p key={meal.id}><time>{meal.time}</time> {meal.name}</p>
      ))}
      {blocked && <p className="muted">Der Browser hat den Ton gesperrt. Tippe einmal auf den Bildschirm.</p>}
      <button className="button primary" onClick={onClose}>Ton ausschalten</button>
    </dialog>
  )
}
