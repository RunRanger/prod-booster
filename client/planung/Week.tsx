import { type DragEvent, useState } from 'react'
import { addDays, dayMonth, dayMonthShort, dayRange, startOfWeek, toIso, weekday, weekdayShort } from '../../shared/dates.ts'
import type { Meal, Task } from '../../shared/types.ts'
import {
  createTask, deleteTask, mealsBetween, setDaySkipped, shoppingLists,
  skippedDays, tasksBetween, updateMeal, updateTask,
} from '../common/api.ts'
import { attempt, patch, useLive, useNow } from '../common/live.ts'
import { Check, Icon } from '../common/ui.tsx'
import { type DialogProps, FormDialog, save, text } from './Dialog.tsx'
import { MealDialog } from './MealDialog.tsx'

type Editing = { kind: 'task'; task: Task } | { kind: 'meal'; meal: Meal | null; date: string }
type Dragged = { kind: 'task' | 'meal'; id: number }

export function Week() {
  const today = toIso(useNow())
  // Auf dem Handy ist nur der ausgewählte Tag zu sehen, am Desktop die ganze Woche.
  const [selected, setSelected] = useState(today)
  const monday = startOfWeek(selected)
  const days = dayRange(monday, 7)
  const tasks = useLive(tasksBetween(monday, days[6]))
  const meals = useLive(mealsBetween(monday, days[6], true))
  const skipped = useLive(skippedDays(monday, days[6]))
  const [editing, setEditing] = useState<Editing | null>(null)
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const [target, setTarget] = useState<string | null>(null)

  const isSkipped = (date: string) => skipped.data?.includes(date) ?? false
  const setSkipped = (date: string, skip: boolean) =>
    void skipped.mutate(
      (all) => (skip ? [...all, date] : all.filter((d) => d !== date)),
      () => setDaySkipped(date, skip),
    )

  function drop(date: string) {
    if (dragged?.kind === 'task') {
      void tasks.mutate(patch<Task>(dragged.id, { date }), () => updateTask(dragged.id, { date }))
    } else if (dragged) {
      void meals.mutate(patch<Meal>(dragged.id, { date }), () => updateMeal(dragged.id, { date }))
    }
    setDragged(null)
    setTarget(null)
  }

  const draggable = (item: Dragged) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', '')
      setDragged(item)
    },
    onDragEnd: () => {
      setDragged(null)
      setTarget(null)
    },
  })

  return (
    <>
      <div className="row week-nav">
        <h2>{dayMonthShort(monday)} – {dayMonthShort(days[6])}</h2>
        <span className="spacer" />
        <button className="button square" aria-label="Vorherige Woche" onClick={() => setSelected(addDays(selected, -7))}>
          <Icon name="left" />
        </button>
        <button className="button" onClick={() => setSelected(today)}>Heute</button>
        <button className="button square" aria-label="Nächste Woche" onClick={() => setSelected(addDays(selected, 7))}>
          <Icon name="right" />
        </button>
      </div>

      <div className="day-strip">
        {days.map((date) => (
          <button
            key={date}
            className={[date === today && 'today', isSkipped(date) && 'is-skipped'].filter(Boolean).join(' ')}
            aria-label={`${weekday(date)}, ${dayMonth(date)}${isSkipped(date) ? ', gestrichen' : ''}`}
            aria-current={date === selected}
            onClick={() => setSelected(date)}
          >
            {weekdayShort(date)}
            <strong>{Number(date.slice(8))}</strong>
          </button>
        ))}
      </div>

      <div
        className="week"
        style={{ gridTemplateColumns: days.map((d) => (isSkipped(d) ? '3.25rem' : 'minmax(0, 1fr)')).join(' ') }}
      >
        {days.map((date) => isSkipped(date) ? (
          <SkippedDay
            key={date}
            date={date}
            selected={date === selected}
            count={[...(meals.data ?? []), ...(tasks.data ?? [])].filter((entry) => entry.date === date).length}
            onRestore={() => setSkipped(date, false)}
          />
        ) : (
          <section
            key={date}
            className={['day', date === selected && 'selected', date === today && 'today', date === target && 'target']
              .filter(Boolean)
              .join(' ')}
            aria-label={`${weekday(date)}, ${dayMonth(date)}`}
            onDragOver={(event) => {
              if (!dragged) return
              event.preventDefault()
              setTarget(date)
            }}
            onDrop={(event) => {
              event.preventDefault()
              drop(date)
            }}
          >
            <h3>
              {weekday(date)} <span className="muted">{dayMonthShort(date)}</span>
              <button
                className="button quiet square strike"
                aria-label={`${weekday(date)} streichen`}
                title="Tag streichen"
                onClick={() => setSkipped(date, true)}
              >
                <Icon name="close" />
              </button>
            </h3>

            <div className="group meals">
              <h4>Mahlzeiten</h4>
              <ul>
                {meals.data
                  ?.filter((meal) => meal.date === date)
                  .map((meal) => (
                    <li key={meal.id} {...draggable({ kind: 'meal', id: meal.id })}>
                      <button
                        className={meal.done ? 'entry is-done' : 'entry'}
                        onClick={() => setEditing({ kind: 'meal', meal, date })}
                      >
                        <time>{meal.time}</time> {meal.name}
                      </button>
                    </li>
                  ))}
              </ul>
              <button className="add" onClick={() => setEditing({ kind: 'meal', meal: null, date })}>
                <Icon name="plus" /> Mahlzeit
              </button>
            </div>

            <div className="group tasks">
              <h4>Aufgaben</h4>
              <ul>
                {tasks.data
                  ?.filter((task) => task.date === date)
                  .map((task) => (
                    <li key={task.id} className="task" {...draggable({ kind: 'task', id: task.id })}>
                      <Check
                        checked={task.done}
                        onChange={(done) =>
                          tasks.mutate(patch<Task>(task.id, { done }), () => updateTask(task.id, { done }))
                        }
                      >
                        <span className="sr-only">{task.title} erledigt</span>
                      </Check>
                      <button
                        className={task.done ? 'entry is-done' : 'entry'}
                        onClick={() => setEditing({ kind: 'task', task })}
                      >
                        {task.title}
                        {task.listName && <small className="list-name">{task.listName}</small>}
                      </button>
                    </li>
                  ))}
              </ul>
              <QuickTask date={date} onCreated={tasks.refresh} />
            </div>
          </section>
        ))}
      </div>

      {editing?.kind === 'task' && (
        <TaskDialog task={editing.task} onSaved={tasks.refresh} onClose={() => setEditing(null)} />
      )}
      {editing?.kind === 'meal' && (
        <MealDialog
          meal={editing.meal}
          date={editing.date}
          onSaved={meals.refresh}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function SkippedDay({ date, selected, count, onRestore }: {
  date: string
  selected: boolean
  /** Einträge, die gespeichert sind und beim Zurückholen wieder erscheinen */
  count: number
  onRestore: () => void
}) {
  const label = `${weekday(date)} wieder hinzufügen`
  const hidden = count === 1 ? '1 Eintrag ausgeblendet' : `${count} Einträge ausgeblendet`
  return (
    <section
      className={selected ? 'day skipped selected' : 'day skipped'}
      aria-label={`${weekday(date)}, ${dayMonth(date)}, gestrichen`}
    >
      <button
        className="button quiet"
        aria-label={count ? `${label}, ${hidden}` : label}
        title={count ? hidden : undefined}
        onClick={onRestore}
      >
        <span>{weekdayShort(date)}</span>
        <Icon name="plus" />
      </button>
    </section>
  )
}

function QuickTask({ date, onCreated }: { date: string; onCreated: () => void }) {
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="quick"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!title.trim() || busy) return
        setBusy(true)
        if (await attempt(() => createTask({ date, title: title.trim() }))) {
          setTitle('')
          onCreated()
        }
        setBusy(false)
      }}
    >
      <input
        value={title}
        maxLength={200}
        placeholder="Neue Aufgabe"
        aria-label={`Neue Aufgabe für ${weekday(date)}`}
        enterKeyHint="done"
        onChange={(event) => setTitle(event.target.value)}
      />
      {title.trim() && (
        <button className="button primary square" aria-label="Aufgabe hinzufügen">
          <Icon name="plus" />
        </button>
      )}
    </form>
  )
}

function TaskDialog({ task, onSaved, onClose }: DialogProps & { task: Task }) {
  const { data: lists } = useLive(shoppingLists())
  const [listId, setListId] = useState(task.listId)
  // Bis die Listen geladen sind, muss die bestehende Verknüpfung wählbar bleiben.
  const options = lists ?? (task.listId !== null ? [{ id: task.listId, name: task.listName ?? '' }] : [])
  return (
    <FormDialog
      title="Aufgabe bearbeiten"
      onClose={onClose}
      onSave={(form) =>
        save(
          () => updateTask(task.id, { title: text(form, 'title'), date: text(form, 'date'), notes: text(form, 'notes'), listId }),
          onSaved,
        )
      }
      onDelete={() => save(() => deleteTask(task.id), onSaved)}
    >
      <label className="field">
        Aufgabe
        <input name="title" defaultValue={task.title} maxLength={200} pattern=".*\S.*" required />
      </label>
      <label className="field">
        Tag
        <input name="date" type="date" defaultValue={task.date} required />
      </label>
      <label className="field">
        Einkaufsliste
        <select value={listId ?? ''} onChange={(e) => setListId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Keine</option>
          {options.map((list) => (
            <option key={list.id} value={list.id}>{list.name}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Notiz
        <textarea name="notes" defaultValue={task.notes} maxLength={5000} rows={3} />
      </label>
    </FormDialog>
  )
}
