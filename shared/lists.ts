import { formatIngredient } from './ingredients.ts'
import type { ShoppingList } from './types.ts'

export const openItems = (list: ShoppingList) => list.items.filter((item) => !item.done)

/** Eine offene Aufgabe ab heute zeigt, dass der Einkauf mit dieser Liste noch ansteht. */
export const isUpcoming = (list: ShoppingList, today: string) =>
  list.tasks.some((task) => !task.done && task.date >= today)

/** Für die Übersicht: wie viel noch fehlt und was. */
export function summarizeOpen(list: ShoppingList): { count: string; items: string } {
  const open = openItems(list)
  if (!list.items.length) return { count: 'Leer', items: '' }
  return {
    count: open.length ? `${open.length} offen` : 'Alles erledigt',
    items: open.map(formatIngredient).join(' · '),
  }
}
