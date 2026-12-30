import { type FormEvent, useState } from 'react'
import { addDays, dayMonthShort, toIso, weekdayShort } from '../../shared/dates.ts'
import { withGuess } from '../../shared/expiry.ts'
import {
  formatAmount, formatIngredient, missingFromList, parseIngredient, splitByStock,
} from '../../shared/ingredients.ts'
import { isUpcoming, openItems, summarizeOpen } from '../../shared/lists.ts'
import type { Ingredient, ShoppingItem, ShoppingList } from '../../shared/types.ts'
import {
  addItems, addStock, createList, deleteItem, deleteList, mealsBetween, moveOpenItems, renameList, setItemDone, shoppingLists, stock,
} from '../common/api.ts'
import { attempt, patch, useLive, useNow } from '../common/live.ts'
import { Check, Icon } from '../common/ui.tsx'

const dateLabel = (date: string) => `${weekdayShort(date)}, ${dayMonthShort(date)}`

export function Lists() {
  const { data: lists, mutate, refresh } = useLive(shoppingLists())
  const [open, setOpen] = useState<number | 'new' | null>(null)
  if (!lists) return null
  const list = lists.find((l) => l.id === open)

  if (open === 'new') {
    return (
      <NewList
        lists={lists}
        onCancel={() => setOpen(null)}
        onCreated={async (id) => {
          await refresh()
          setOpen(id)
        }}
      />
    )
  }

  if (list) {
    return (
      <ListDetail
        // Der Name ist ein eigenes Eingabefeld, das pro Liste neu beginnt.
        key={list.id}
        list={list}
        change={(changes, action) => mutate(patch<ShoppingList>(list.id, changes), action)}
        onAdded={refresh}
        onBack={() => setOpen(null)}
        onDelete={() => {
          if (!confirm(`„${list.name}“ löschen? Verbundene Aufgaben bleiben bestehen.`)) return
          setOpen(null)
          void mutate((all) => all.filter((l) => l.id !== list.id), () => deleteList(list.id))
        }}
      />
    )
  }

  return (
    <div className="lists">
      <div className="row">
        <h2>Einkaufslisten</h2>
        <span className="spacer" />
        <button className="button primary" onClick={() => setOpen('new')}>
          <Icon name="plus" /> Neue Liste
        </button>
      </div>
      {lists.length === 0 && (
        <p className="empty">Noch keine Liste. Eine neue Liste übernimmt die Zutaten deiner geplanten Mahlzeiten.</p>
      )}
      <ul className="stack">
        {lists.map((l) => (
          <li key={l.id}>
            <button className="card" onClick={() => setOpen(l.id)}>
              <strong>{l.name}</strong>
              <span className="muted">{summarizeOpen(l).count}</span>
              {summarizeOpen(l).items && <span className="open-items">{summarizeOpen(l).items}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function NewList({ lists, onCancel, onCreated }: {
  lists: ShoppingList[]
  onCancel: () => void
  onCreated: (id: number) => void
}) {
  const today = toIso(useNow())
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(addDays(today, 6))
  const [name, setName] = useState<string | null>(null)
  const [skippedMeals, setSkippedMeals] = useState<number[]>([])
  // Weicht die Auswahl vom Vorschlag ab, steht der Artikel hier: Fehlendes ist an, Vorhandenes aus.
  const [flipped, setFlipped] = useState<string[]>([])
  // Ebenso für offene Artikel früherer Listen, nach Id.
  const [flippedOpen, setFlippedOpen] = useState<number[]>([])
  const [withTask, setWithTask] = useState(true)
  const [taskDate, setTaskDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const { data: planned } = useLive(mealsBetween(from, to))
  const { data: inStock, refresh: refreshStock } = useLive(stock())
  // Für abgehakte Mahlzeiten ist nichts mehr zu kaufen.
  const meals = planned?.filter((meal) => !meal.done)

  const chosenMeals = (meals ?? []).filter((meal) => !skippedMeals.includes(meal.id))
  const earlier = lists.filter((list) => openItems(list).length > 0)
  // Was für einen anstehenden Einkauf gedacht ist, bleibt ohne Zutun dort.
  const isCarried = (list: ShoppingList, item: ShoppingItem) => isUpcoming(list, today) === flippedOpen.includes(item.id)
  const carried = earlier.flatMap((list) => openItems(list).filter((item) => isCarried(list, item)))
  const needed = chosenMeals.flatMap((meal) => meal.ingredients)
  const { covered } = splitByStock(needed, inStock ?? [])
  const missing = missingFromList(needed, inStock ?? [], carried)
  const keyOf = (i: Ingredient) => `${i.name.toLowerCase()}|${i.amount === null}|${i.unit}`
  const isFlipped = (i: Ingredient) => flipped.includes(keyOf(i))
  const chosen = [...missing.filter((i) => !isFlipped(i)), ...covered.filter(isFlipped)]
  const listName = name ?? `Einkauf ${dayMonthShort(from)} – ${dayMonthShort(to)}`

  const toggle = <K,>(all: K[], key: K, include: boolean) => (include ? all.filter((k) => k !== key) : [...all, key])

  const choice = (ingredient: Ingredient, suggested: boolean) => (
    <Check
      key={keyOf(ingredient)}
      kind="choice"
      checked={suggested !== isFlipped(ingredient)}
      onChange={(include) => setFlipped(toggle(flipped, keyOf(ingredient), include === suggested))}
    >
      {formatIngredient(ingredient)}
    </Check>
  )

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    let id = 0
    const ok = await attempt(async () => {
      id = await createList(listName.trim(), chosen, withTask ? { date: taskDate, title: 'Einkaufen' } : null)
    })
    // Schlägt nur das Übertragen fehl, bleiben die Artikel auf der alten Liste und die neue öffnet sich trotzdem.
    if (ok && carried.length) await attempt(() => moveOpenItems(carried.map((item) => item.id), id))
    setBusy(false)
    if (ok) onCreated(id)
  }

  return (
    <form className="lists stack" onSubmit={submit}>
      <button type="button" className="button quiet back" onClick={onCancel}>
        <Icon name="left" /> Alle Listen
      </button>
      <h2>Neue Einkaufsliste</h2>
      <label className="field">
        Name
        <input value={listName} maxLength={200} pattern=".*\S.*" required onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="pair">
        <label className="field">
          Mahlzeiten von
          <input
            type="date"
            value={from}
            required
            onChange={(e) => {
              if (!e.target.value) return
              setFrom(e.target.value)
              if (e.target.value > to) setTo(e.target.value)
            }}
          />
        </label>
        <label className="field">
          bis
          <input type="date" value={to} min={from} required onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
      </div>

      <fieldset className="panel meals">
        <legend>Mahlzeiten</legend>
        {meals?.length === 0 && (
          <p className="empty">In diesem Zeitraum ist nichts geplant. Du kannst die Liste leer anlegen und selbst füllen.</p>
        )}
        {meals?.map((meal) => (
          <Check
            key={meal.id}
            kind="choice"
            checked={!skippedMeals.includes(meal.id)}
            onChange={(include) => setSkippedMeals(toggle(skippedMeals, meal.id, include))}
          >
            {meal.name} <span className="muted">{dateLabel(meal.date)}</span>
          </Check>
        ))}
      </fieldset>

      {earlier.length > 0 && (
        <fieldset className="panel shopping">
          <legend>Offen aus früheren Listen</legend>
          <p className="muted">Ausgewähltes wandert von der alten auf die neue Liste.</p>
          {earlier.map((list) => {
            const items = openItems(list)
            const all = items.every((item) => isCarried(list, item))
            const setCarried = (changed: ShoppingItem[], carry: boolean) => {
              const ids = changed.map((item) => item.id)
              const others = flippedOpen.filter((id) => !ids.includes(id))
              setFlippedOpen(carry === isUpcoming(list, today) ? [...others, ...ids] : others)
            }
            return (
              <section key={list.id} className="earlier" aria-label={list.name}>
                <div className="missing">
                  <h3>{list.name}</h3>
                  <button type="button" className="button" onClick={() => setCarried(items, !all)}>
                    {all ? 'Keine' : 'Alle'}
                  </button>
                </div>
                {items.map((item) => (
                  <Check
                    key={item.id}
                    kind="choice"
                    checked={isCarried(list, item)}
                    onChange={(carry) => setCarried([item], carry)}
                  >
                    {formatIngredient(item)}
                  </Check>
                ))}
              </section>
            )
          })}
        </fieldset>
      )}
      {missing.length > 0 && (
        <fieldset className="panel shopping">
          <legend>Fehlt noch</legend>
          {missing.map((ingredient) => (
            <div key={keyOf(ingredient)} className="missing">
              {choice(ingredient, true)}
              <HaveIt ingredient={ingredient} onSaved={refreshStock} />
            </div>
          ))}
        </fieldset>
      )}
      {covered.length > 0 && (
        <fieldset className="panel shopping">
          <legend>Schon im Bestand</legend>
          <p className="muted">Kommt nicht auf die Liste. Wähle aus, was du trotzdem kaufen willst.</p>
          {covered.map((ingredient) => choice(ingredient, false))}
        </fieldset>
      )}

      <fieldset className="panel tasks">
        <legend>Aufgabe</legend>
        <Check kind="choice" checked={withTask} onChange={setWithTask}>
          Aufgabe „Einkaufen“ anlegen und mit der Liste verbinden
        </Check>
        {withTask && (
          <label className="field">
            Tag
            <input type="date" value={taskDate} required onChange={(e) => setTaskDate(e.target.value)} />
          </label>
        )}
      </fieldset>

      <button className="button primary" disabled={busy || !meals || !inStock}>Liste anlegen</button>
    </form>
  )
}

/** Trägt eine Zutat, die doch da ist, in den Bestand ein. */
function HaveIt({ ingredient, onSaved }: { ingredient: Ingredient; onSaved: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="button"
      disabled={busy}
      aria-label={`${formatIngredient(ingredient)} ist schon da, in den Bestand eintragen`}
      title="In den Bestand eintragen"
      onClick={async () => {
        setBusy(true)
        if (await attempt(() => addStock([withGuess(ingredient, toIso(new Date()))]))) await onSaved()
        setBusy(false)
      }}
    >
      Habe ich
    </button>
  )
}

/** Was die geplanten Mahlzeiten der nächsten 7 Tage über Bestand und Liste hinaus brauchen. */
function Missing({ list, onAdd }: { list: ShoppingList; onAdd: (items: Ingredient[]) => Promise<unknown> }) {
  const today = toIso(useNow())
  const { data: meals } = useLive(mealsBetween(today, addDays(today, 6)))
  const { data: inStock, refresh } = useLive(stock())
  const [busy, setBusy] = useState(false)
  if (!meals || !inStock) return null

  const needed = meals.filter((meal) => !meal.done).flatMap((meal) => meal.ingredients)
  const missing = missingFromList(needed, inStock, list.items)

  async function add(items: Ingredient[]) {
    setBusy(true)
    await onAdd(items)
    setBusy(false)
  }

  return (
    <section className="panel" aria-label="Fehlt für die nächsten 7 Tage">
      <div className="row">
        <h3>Fehlt für die nächsten 7 Tage</h3>
        <span className="spacer" />
        {missing.length > 1 && (
          <button className="button" disabled={busy} onClick={() => add(missing)}>Alle auf die Liste</button>
        )}
      </div>
      {missing.length === 0 && <p className="muted">Nichts. Alles ist im Bestand oder steht auf dieser Liste.</p>}
      <ul>
        {missing.map((ingredient) => (
          <li key={`${ingredient.name}|${ingredient.unit}`} className="missing">
            <span>{formatIngredient(ingredient)}</span>
            <HaveIt ingredient={ingredient} onSaved={refresh} />
            <button
              className="button primary square"
              disabled={busy}
              aria-label={`${formatIngredient(ingredient)} auf die Liste`}
              title="Auf die Liste"
              onClick={() => add([ingredient])}
            >
              <Icon name="plus" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ListDetail({ list, change, onAdded, onBack, onDelete }: {
  list: ShoppingList
  change: (changes: Partial<ShoppingList>, action: () => Promise<unknown>) => Promise<boolean>
  onAdded: () => Promise<void>
  onBack: () => void
  onDelete: () => void
}) {
  const [name, setName] = useState(list.name)
  const [line, setLine] = useState('')
  const [busy, setBusy] = useState(false)

  function rename() {
    const next = name.trim()
    if (!next) setName(list.name)
    else if (next !== list.name) void change({ name: next }, () => renameList(list.id, next))
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const item = parseIngredient(line)
    if (!item || busy) return
    setBusy(true)
    if (await attempt(() => addItems(list.id, [item]))) {
      setLine('')
      onAdded()
    }
    setBusy(false)
  }

  return (
    <div className="lists stack shopping">
      <button className="button quiet back" onClick={onBack}>
        <Icon name="left" /> Alle Listen
      </button>
      <input
        className="list-title"
        aria-label="Name der Liste"
        value={name}
        maxLength={200}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <p className="muted">
        {list.tasks.length > 0
          ? `Verbunden mit: ${list.tasks.map((task) => `${task.title} (${dateLabel(task.date)})`).join(', ')}`
          : 'Mit keiner Aufgabe verbunden. Öffne in der Woche eine Aufgabe, um die Liste dort auszuwählen.'}
      </p>
      <form className="row add-item" onSubmit={add}>
        <input
          value={line}
          maxLength={200}
          placeholder="z. B. 2 l Milch"
          aria-label="Artikel hinzufügen"
          onChange={(e) => setLine(e.target.value)}
        />
        <button className="button primary" disabled={!line.trim() || busy}>Hinzufügen</button>
      </form>
      {list.items.length === 0 && <p className="empty">Die Liste ist leer.</p>}
      <ul className="panel items">
        {/* Offenes zuerst */}
        {list.items.toSorted((a, b) => Number(a.done) - Number(b.done)).map((item) => (
          <li key={item.id}>
            <Check
              checked={item.done}
              onChange={(done) =>
                change({ items: patch<ShoppingItem>(item.id, { done })(list.items) }, () => setItemDone(item.id, done))
              }
            >
              {item.name} <span className="muted">{formatAmount(item)}</span>
            </Check>
            <button
              className="button quiet square"
              aria-label={`${item.name} entfernen`}
              onClick={() =>
                change({ items: list.items.filter((i) => i.id !== item.id) }, () => deleteItem(item.id))
              }
            >
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ul>
      <Missing
        list={list}
        onAdd={async (items) => {
          if (await attempt(() => addItems(list.id, items))) await onAdded()
        }}
      />
      <button className="button danger back" onClick={onDelete}>Liste löschen</button>
    </div>
  )
}
