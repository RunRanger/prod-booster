import { addDays, dayMonthShort } from './dates.ts'
import { formatAmount, ingredientKey, mergeInBase, readable } from './ingredients.ts'
import type { Ingredient, StockEntry, StockItem } from './types.ts'

/** So viele Tage vor dem MHD gilt etwas als „läuft bald ab“. */
const SOON = 4

/** Hält ohnehin lange, auch wenn der Name nach Frischem klingt. */
const LONG_LASTING =
  /tiefkühl|\btk\b|konserve|passiert|getrocknet|pulver|gewürz|brühe|mark\b|kokos|soja|h-milch|milchreis|kondens|ketchup|thunfisch|chips|flocken/i

/** Grobe Haltbarkeit in Tagen ab Einkauf, das Erste passt. Fleisch und Fisch bewusst knapp. */
const SHELF_LIFE: [RegExp, number][] = [
  [/hack|mett|tatar/i, 2],
  [/räucherlachs|räucherfisch/i, 10],
  [/fisch|lachs|forelle|kabeljau|garnele/i, 2],
  [/salami|schinken|speck|aufschnitt|wurst|würstchen/i, 10],
  [/hähnchen|huhn|pute|geflügel|steak|schnitzel|gulasch|fleisch|filet/i, 3],
  [/parmesan|hartkäse|bergkäse/i, 45],
  [/frischkäse|mozzarella|feta|käse|quark|skyr|joghurt|sahne|schmand|crème|creme fraîche/i, 14],
  [/buttermilch|milch|kefir/i, 7],
  [/butter|margarine/i, 40],
  [/\bei(er)?\b/i, 21],
  [/tofu|hummus/i, 14],
  [/brot|brötchen|toast|baguette/i, 5],
  [/himbeer|erdbeer|brombeer|heidelbeer|beeren|spinat|rucola|salat|pilz|champignon|kräuter|basilikum|petersilie|schnittlauch/i, 4],
  [/banane|avocado|tomate|gurke|zucchini|paprika|brokkoli|blumenkohl|traube|pfirsich|aubergine|lauch/i, 7],
  [/apfel|äpfel|birne|orange|zitrone|limette|karotte|möhre|kohl|sellerie/i, 21],
  [/kartoffel|zwiebel|knoblauch|kürbis/i, 30],
]

/** Schätzt ein MHD für frische Lebensmittel. null heißt: hält lange oder unbekannt. */
export function guessBestBefore({ name, unit }: Pick<Ingredient, 'name' | 'unit'>, today: string): string | null {
  if (unit === 'Dose' || unit === 'Glas' || LONG_LASTING.test(name)) return null
  const days = SHELF_LIFE.find(([pattern]) => pattern.test(name))?.[1]
  return days === undefined ? null : addDays(today, days)
}

export function withGuess(item: Ingredient, today: string): StockEntry {
  const bestBefore = guessBestBefore(item, today)
  return { ...item, bestBefore, bestBeforeEstimated: bestBefore !== null }
}

const inStock = (item: StockItem) => item.amount !== 0 && item.bestBefore !== null

/** Läuft in den nächsten Tagen ab oder ist schon darüber. */
export const isExpiring = (item: StockItem, today: string) =>
  inStock(item) && item.bestBefore! <= addDays(today, SOON)

/** Was am Tag einer Mahlzeit noch gut ist, aber kurz danach abläuft. Das Früheste steht vorn. */
export function toUseUp(stock: StockItem[], day: string): StockItem[] {
  return stock
    .filter((item) => isExpiring(item, day) && item.bestBefore! >= day)
    .sort((a, b) => a.bestBefore!.localeCompare(b.bestBefore!) || a.name.localeCompare(b.name, 'de'))
}

/**
 * Was vom Bestand übrig ist, wenn diese Zutaten verbraucht sind.
 * Lässt sich die Menge nicht verrechnen, gilt der Artikel als verbraucht.
 */
export function leftAfter(stock: StockItem[], ingredients: Ingredient[]): StockItem[] {
  let left = stock.filter((item) => item.amount !== 0)
  for (const need of mergeInBase(ingredients)) {
    const matches = (item: StockItem) => ingredientKey(item.name) === ingredientKey(need.name)
    const comparable = (item: StockItem) =>
      matches(item) && need.amount !== null && item.amount !== null && item.unit === need.unit
    left = left.some(comparable)
      ? left.map((item) =>
          comparable(item)
            ? { ...item, amount: Math.max(0, Math.round((item.amount! - need.amount!) * 1000) / 1000) }
            : item,
        )
      : left.filter((item) => !matches(item))
  }
  return left.filter((item) => item.amount !== 0)
}

/** Artikel, die ein Gericht mitverbraucht. */
export const usedUpBy = (ingredients: Ingredient[], items: StockItem[]) =>
  items.filter((item) => ingredients.some((i) => ingredientKey(i.name) === ingredientKey(item.name)))

/** „MHD ca. 24. Dez.“ */
export const formatBestBefore = ({ bestBefore, bestBeforeEstimated }: Omit<StockEntry, keyof Ingredient>) =>
  bestBefore ? `MHD ${bestBeforeEstimated ? 'ca. ' : ''}${dayMonthShort(bestBefore)}` : ''

/** „250 g Hähnchenbrust, MHD ca. 24. Dez.“ */
export const describeExpiring = (item: StockItem) =>
  `${`${formatAmount(readable(item))} ${item.name}`.trim()}, ${formatBestBefore(item)}`
