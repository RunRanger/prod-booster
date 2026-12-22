export interface Ingredient {
  name: string
  amount: number | null
  unit: string
}

/** Menge null heißt „vorhanden, Menge unbekannt“, 0 heißt „vermutlich leer“. */
export interface StockEntry extends Ingredient {
  /** Mindesthaltbar bis, YYYY-MM-DD */
  bestBefore: string | null
  /** Geschätzt, nicht von der Packung abgelesen */
  bestBeforeEstimated: boolean
}

/** Artikel im Bestand */
export interface StockItem extends StockEntry {
  id: number
  /** Nach dem Kochen soll jemand nachsehen, ob noch etwas da ist. */
  needsCheck: boolean
}

export interface Task {
  id: number
  /** YYYY-MM-DD */
  date: string
  title: string
  notes: string
  done: boolean
  listId: number | null
  listName: string | null
}

export interface Meal {
  id: number
  /** YYYY-MM-DD */
  date: string
  /** HH:MM */
  time: string
  name: string
  done: boolean
  ingredients: Ingredient[]
  /** Kochanleitung, ein Schritt pro Zeile */
  instructions: string
}

/** Wiederverwendbare Mahlzeit ohne Tag und Uhrzeit */
export interface MealPreset {
  id: number
  name: string
  ingredients: Ingredient[]
  instructions: string
}

export interface ShoppingItem extends Ingredient {
  id: number
  done: boolean
}

export interface ShoppingList {
  id: number
  name: string
  items: ShoppingItem[]
  tasks: Pick<Task, 'id' | 'date' | 'title' | 'done'>[]
}
