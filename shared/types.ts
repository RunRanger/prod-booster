export interface Ingredient {
  name: string
  amount: number | null
  unit: string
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
}

/** Wiederverwendbare Mahlzeit ohne Tag und Uhrzeit */
export interface MealPreset {
  id: number
  name: string
  ingredients: Ingredient[]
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
