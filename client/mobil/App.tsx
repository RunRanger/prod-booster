import { useState } from 'react'
import { relativeDay, dayMonth, openSince, toIso } from '../../shared/dates.ts'
import { formatAmount } from '../../shared/ingredients.ts'
import { openItems, summarizeOpen } from '../../shared/lists.ts'
import type { ShoppingItem, ShoppingList, Task } from '../../shared/types.ts'
import { setItemDone, shoppingLists, tasksForDay, updateTask } from '../common/api.ts'
import { patch, useLive, useNow } from '../common/live.ts'
import { StockPanel } from '../common/stock.tsx'
import { ThemeButton } from '../common/theme.tsx'
import { Check, DayPicker, Icon } from '../common/ui.tsx'

export function App() {
  const [tab, setTab] = useState<'shopping' | 'stock' | 'tasks'>('shopping')
  const [listId, setListId] = useState<number | null>(null)

  return (
    <>
      <main className={tab}>
        {tab === 'shopping' && <Shopping listId={listId} onSelect={setListId} />}
        {tab === 'stock' && <StockPanel aside={<ThemeButton />} />}
        {tab === 'tasks' && (
          <Tasks
            onOpenList={(id) => {
              setListId(id)
              setTab('shopping')
            }}
          />
        )}
      </main>
      <nav className="tabs">
        <button className="shopping" aria-current={tab === 'shopping'} onClick={() => setTab('shopping')}>
          Einkaufen
        </button>
        <button className="stock" aria-current={tab === 'stock'} onClick={() => setTab('stock')}>
          Bestand
        </button>
        <button className="tasks" aria-current={tab === 'tasks'} onClick={() => setTab('tasks')}>
          Aufgaben
        </button>
      </nav>
    </>
  )
}

function Shopping({ listId, onSelect }: { listId: number | null; onSelect: (id: number | null) => void }) {
  const { data: lists, mutate } = useLive(shoppingLists())
  if (!lists) return null

  const list = lists.find((l) => l.id === listId)
  if (!list) {
    return (
      <>
        <header>
          <h1>Einkaufslisten</h1>
          <ThemeButton />
        </header>
        {lists.length === 0 && <p className="empty">Noch keine Liste. Du legst sie im Bereich Planung an.</p>}
        <ul className="cards">
          {lists.map((l) => (
            <li key={l.id}>
              <button className="card" onClick={() => onSelect(l.id)}>
                <strong>{l.name}</strong>
                <span className="muted">{summarizeOpen(l).count}</span>
                <Icon name="right" />
                {summarizeOpen(l).items && <span className="open-items">{summarizeOpen(l).items}</span>}
              </button>
            </li>
          ))}
        </ul>
      </>
    )
  }

  const toggle = (item: ShoppingItem, done: boolean) =>
    mutate(
      patch<ShoppingList>(list.id, { items: patch<ShoppingItem>(item.id, { done })(list.items) }),
      () => setItemDone(item.id, done),
    )
  const rows = (done: boolean) =>
    list.items
      .filter((item) => item.done === done)
      .map((item) => (
        <li key={item.id}>
          <Check checked={item.done} onChange={(checked) => toggle(item, checked)}>
            {item.name} <span className="amount">{formatAmount(item)}</span>
          </Check>
        </li>
      ))
  const open = openItems(list).length

  return (
    <>
      <button className="button quiet back" onClick={() => onSelect(null)}>
        <Icon name="left" /> Alle Listen
      </button>
      <h1>{list.name}</h1>
      {open > 0 ? <ul className="rows">{rows(false)}</ul> : <p className="empty">Alles erledigt.</p>}
      {open < list.items.length && (
        <>
          <h2>Im Wagen</h2>
          <ul className="rows">{rows(true)}</ul>
        </>
      )}
    </>
  )
}

function Tasks({ onOpenList }: { onOpenList: (id: number) => void }) {
  const today = toIso(useNow())
  // null folgt dem aktuellen Tag über Mitternacht hinweg.
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked ?? today
  const { data: tasks, mutate } = useLive(tasksForDay(date, today))

  return (
    <>
      <header>
        <h1>{relativeDay(date, today)}, {dayMonth(date)}</h1>
        <ThemeButton />
      </header>
      <DayPicker date={date} today={today} onChange={(day) => setPicked(day === today ? null : day)} />
      {tasks?.length === 0 && <p className="empty">Für diesen Tag ist nichts geplant.</p>}
      <ul className="rows">
        {tasks?.map((task) => (
          <li key={task.id}>
            <Check
              checked={task.done}
              onChange={(done) => mutate(patch<Task>(task.id, { done }), () => updateTask(task.id, { done }))}
            >
              {task.title}
              {task.date < date && <small>{openSince(task.date, today)}</small>}
              {task.notes && <small>{task.notes}</small>}
            </Check>
            {task.listId !== null && (
              <button className="list-link" onClick={() => onOpenList(task.listId!)}>
                {task.listName} <Icon name="right" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
