import { FunctionsHttpError } from '@supabase/supabase-js'
import type { Ingredient, Meal, MealPreset, ShoppingList, StockEntry, StockItem, Task } from '../../shared/types.ts'
import { supabase } from './supabase.ts'

export type TaskInput = Pick<Task, 'date' | 'title' | 'notes' | 'done' | 'listId'>
export type MealInput = Pick<Meal, 'date' | 'time' | 'name' | 'ingredients' | 'instructions'>

/** Eine Abfrage mit Schlüssel, damit `useLive` weiß, wann sie sich ändert. */
export interface Query<T> {
  key: string
  load: () => Promise<T>
}

async function run<T>(request: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await request
  if (error) throw new Error(error.message)
  return data as T
}

const TASK_COLUMNS = 'id, date, title, notes, done, listId:list_id, list:shopping_lists(name)'
const MEAL_COLUMNS = 'id, date, time, name, done, ingredients, instructions'
const LIST_COLUMNS =
  'id, name, items:shopping_items(id, name, amount, unit, done), tasks(id, date, title, done)'

type TaskRow = Omit<Task, 'listName'> & { list: { name: string } | null }
const toTask = ({ list, ...task }: TaskRow): Task => ({ ...task, listName: list?.name ?? null })

export const tasksBetween = (from: string, to: string): Query<Task[]> => ({
  key: `tasks ${from} ${to}`,
  load: async () =>
    (
      await run<TaskRow[]>(
        supabase.from('tasks').select(TASK_COLUMNS).gte('date', from).lte('date', to).order('id'),
      )
    ).map(toTask),
})

/** Aufgaben eines Tages. Für heute stehen danach auch die offenen früherer Tage, die neuesten zuerst. */
export const tasksForDay = (date: string, today: string): Query<Task[]> =>
  date !== today
    ? tasksBetween(date, date)
    : {
        key: `tasks today ${today}`,
        load: async () =>
          (
            await run<TaskRow[]>(
              supabase
                .from('tasks')
                .select(TASK_COLUMNS)
                .or(`date.eq.${today},and(date.lt.${today},done.is.false)`)
                .order('date', { ascending: false })
                .order('id'),
            )
          ).map(toTask),
      }

/** Gestrichene Tage als YYYY-MM-DD */
export const skippedDays = (from: string, to: string): Query<string[]> => ({
  key: `skipped ${from} ${to}`,
  load: async () => {
    const rows = await run<{ date: string }[]>(
      supabase.from('skipped_days').select('date').gte('date', from).lte('date', to),
    )
    return rows.map((row) => row.date)
  },
})

export const setDaySkipped = (date: string, skipped: boolean) =>
  run<null>(
    skipped
      ? supabase.from('skipped_days').insert({ date })
      : supabase.from('skipped_days').delete().eq('date', date),
  )

/** Mahlzeiten an gestrichenen Tagen fehlen, außer mit `withSkipped`. */
export const mealsBetween = (from: string, to: string, withSkipped = false): Query<Meal[]> => ({
  key: `meals ${from} ${to} ${withSkipped}`,
  load: async () => {
    const [rows, skipped] = await Promise.all([
      run<Meal[]>(
        supabase
          .from('meals')
          .select(MEAL_COLUMNS)
          .gte('date', from)
          .lte('date', to)
          .order('date')
          .order('time')
          .order('id'),
      ),
      withSkipped ? Promise.resolve<string[]>([]) : skippedDays(from, to).load(),
    ])
    // Postgres liefert HH:MM:SS.
    return rows
      .filter((meal) => !skipped.includes(meal.date))
      .map((meal) => ({ ...meal, time: meal.time.slice(0, 5) }))
  },
})

export const shoppingLists = (): Query<ShoppingList[]> => ({
  key: 'lists',
  load: () =>
    run(
      supabase
        .from('shopping_lists')
        .select(LIST_COLUMNS)
        .order('id', { ascending: false })
        .order('id', { referencedTable: 'shopping_items' })
        .order('date', { referencedTable: 'tasks' }),
    ),
})

const taskRow = ({ listId, ...rest }: Partial<TaskInput>) =>
  listId === undefined ? rest : { ...rest, list_id: listId }

export const createTask = (task: Partial<TaskInput> & Pick<TaskInput, 'date' | 'title'>) =>
  run<null>(supabase.from('tasks').insert(taskRow(task)))
export const updateTask = (id: number, changes: Partial<TaskInput>) =>
  run<null>(supabase.from('tasks').update(taskRow(changes)).eq('id', id))
export const deleteTask = (id: number) => run<null>(supabase.from('tasks').delete().eq('id', id))

export const createMeal = (meal: MealInput) => run<null>(supabase.from('meals').insert(meal))
export const updateMeal = (id: number, changes: Partial<MealInput>) =>
  run<null>(supabase.from('meals').update(changes).eq('id', id))
/** Zieht beim Abhaken die Zutaten vom Bestand ab und gibt sie beim Zurücknehmen wieder dazu. */
export const setMealDone = (id: number, done: boolean) =>
  run<null>(supabase.rpc('set_meal_done', { meal_id: id, is_done: done }))
export const deleteMeal = (id: number) => run<null>(supabase.from('meals').delete().eq('id', id))

export const presets = (): Query<MealPreset[]> => ({
  key: 'presets',
  load: () => run(supabase.from('meal_presets').select('id, name, ingredients, instructions')),
})

export const createPreset = (preset: Omit<MealPreset, 'id'>) =>
  run<null>(supabase.from('meal_presets').insert(preset))
export const updatePreset = (id: number, changes: Omit<MealPreset, 'id'>) =>
  run<null>(supabase.from('meal_presets').update(changes).eq('id', id))
export const deletePreset = (id: number) => run<null>(supabase.from('meal_presets').delete().eq('id', id))

export interface Settings {
  /** Grundregeln für Gerichtevorschläge, eine pro Zeile */
  foodRules: string
  servings: number
}

export const settings = (): Query<Settings> => ({
  key: 'settings',
  load: async () =>
    (await run<Settings | null>(
      supabase.from('settings').select('foodRules:food_rules, servings').maybeSingle(),
    )) ?? { foodRules: '', servings: 2 },
})

export const saveSettings = async ({ foodRules, servings }: Settings) => {
  const { data } = await supabase.auth.getSession()
  await run<null>(
    supabase.from('settings').upsert({ user_id: data.session?.user.id, food_rules: foodRules, servings }),
  )
}

export interface SuggestedMeal {
  name: string
  description: string
  minutes: number
  /** Schätzungen des Modells pro Portion, 0 wenn unbekannt */
  calories: number
  protein: number
  ingredients: Ingredient[]
  /** Kochanleitung, ein Schritt pro Zeile */
  instructions: string
}

const AI_ERRORS: Record<string, string> = {
  not_configured: 'Es ist noch kein KI-Anbieter eingerichtet. Wie das geht, steht in der README.',
  limit: 'Das Tageslimit für die KI ist erreicht. Morgen geht es weiter.',
  login: 'Deine Anmeldung ist abgelaufen. Lade die Seite neu und melde dich an.',
  credits: 'Das Guthaben beim KI-Anbieter ist leer. Lade es dort auf, bei Gemini unter aistudio.google.com/billing.',
  busy: 'Der KI-Anbieter ist gerade überlastet oder sein Limit ist erreicht. Versuche es in ein paar Minuten noch einmal.',
  provider: 'Der KI-Anbieter hat nicht richtig geantwortet. Versuche es noch einmal.',
}

/** Fehlertexte sind für die Anzeige gedacht. */
async function askAi<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body })
  if (data) return data
  const code =
    error instanceof FunctionsHttpError ? ((await error.context.json().catch(() => null))?.error as string) : ''
  throw new Error(AI_ERRORS[code] ?? 'Die KI ist nicht erreichbar. Prüfe die Verbindung.')
}

/** Schlägt Gerichte vor. An den Anbieter gehen nur diese Vorgaben. */
export const suggestMeals = async (input: { rules: string; wishes: string; servings: number; maxMinutes: number; useUp: string[] }) =>
  (await askAi<{ meals: SuggestedMeal[] }>('suggest-meals', input)).meals

export type ScanKind = 'receipt' | 'shelf'

/** Vom Modell gelesenes Datum oder, wenn keins zu sehen ist, seine Schätzung in Tagen */
export interface ScannedItem extends Ingredient {
  bestBefore: string | null
  shelfLifeDays: number | null
}

/** Liest Lebensmittel aus Kassenbons oder Fotos. `knownNames` hilft, vorhandene Artikel gleich zu benennen. */
export const scanStock = async (input: {
  kind: ScanKind
  files: { mimeType: string; data: string }[]
  knownNames: string[]
}) => (await askAi<{ items: ScannedItem[] }>('scan-stock', input)).items

export interface AiUsage {
  requestsToday: number
  dailyLimit: number
  monthRequests: number
  monthInput: number
  monthOutput: number
}

export const aiUsage = (): Query<AiUsage> => ({
  key: 'ai usage',
  load: () =>
    run(
      supabase
        .rpc('ai_usage_summary')
        .select(
          'requestsToday:requests_today, dailyLimit:daily_limit, monthRequests:month_requests, monthInput:month_input, monthOutput:month_output',
        )
        .single(),
    ),
})

export const stock = (): Query<StockItem[]> => ({
  key: 'stock',
  load: () =>
    run(
      supabase
        .from('stock_items')
        .select(
          'id, name, amount, unit, needsCheck:needs_check, bestBefore:best_before, bestBeforeEstimated:best_before_estimated',
        ),
    ),
})
/** Addiert bekannte Mengen oder ersetzt sie. */
export const addStock = (items: StockEntry[], replace = false) =>
  run<null>(supabase.rpc('add_stock', { items, replace_existing: replace }))
export const replaceStockItem = (id: number, item: StockEntry) =>
  run<null>(supabase.rpc('replace_stock_item', { item_id: id, item }))
export const deleteStockItem = (id: number) => run<null>(supabase.from('stock_items').delete().eq('id', id))

export const createList = (name: string, items: Ingredient[], task: { date: string; title: string } | null) =>
  run<number>(
    supabase.rpc('create_shopping_list', {
      list_name: name,
      items,
      task_date: task?.date ?? null,
      task_title: task?.title ?? null,
    }),
  )
export const renameList = (id: number, name: string) =>
  run<null>(supabase.from('shopping_lists').update({ name }).eq('id', id))
export const deleteList = (id: number) => run<null>(supabase.from('shopping_lists').delete().eq('id', id))

export const addItems = (listId: number, items: Ingredient[]) =>
  run<null>(supabase.from('shopping_items').insert(items.map((item) => ({ ...item, list_id: listId }))))
/** Inzwischen abgehakte Artikel bleiben, wo sie sind. */
export const moveOpenItems = (ids: number[], listId: number) =>
  run<null>(supabase.from('shopping_items').update({ list_id: listId }).in('id', ids).eq('done', false))
export const setItemDone = (id: number, done: boolean) =>
  run<null>(supabase.from('shopping_items').update({ done }).eq('id', id))
export const deleteItem = (id: number) => run<null>(supabase.from('shopping_items').delete().eq('id', id))
