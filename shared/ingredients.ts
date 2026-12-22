import type { Ingredient } from './types.ts'

/** Einheit mit Schreibweisen und Mehrzahl. */
const UNITS: { unit: string; plural?: string; aliases?: string[] }[] = [
  { unit: 'g', aliases: ['gramm', 'gr'] },
  { unit: 'kg', aliases: ['kilo', 'kilogramm'] },
  { unit: 'ml', aliases: ['milliliter'] },
  { unit: 'cl' },
  { unit: 'l', aliases: ['liter'] },
  { unit: 'EL', aliases: ['esslöffel'] },
  { unit: 'TL', aliases: ['teelöffel'] },
  { unit: 'Prise', plural: 'Prisen' },
  { unit: 'Stück', aliases: ['stk', 'st'] },
  { unit: 'Dose', plural: 'Dosen' },
  { unit: 'Packung', plural: 'Packungen', aliases: ['pck', 'pkg', 'päckchen'] },
  { unit: 'Bund' },
  { unit: 'Zehe', plural: 'Zehen' },
  { unit: 'Scheibe', plural: 'Scheiben' },
  { unit: 'Becher' },
  { unit: 'Glas', plural: 'Gläser' },
  { unit: 'Flasche', plural: 'Flaschen' },
  { unit: 'Tasse', plural: 'Tassen' },
]

export const UNIT_NAMES = UNITS.map(({ unit }) => unit)

const byAlias = new Map(
  UNITS.flatMap(({ unit, plural, aliases = [] }) =>
    [unit, ...(plural ? [plural] : []), ...aliases].map((a) => [a.toLowerCase(), unit] as const),
  ),
)
const plurals = new Map(UNITS.map(({ unit, plural }) => [unit, plural ?? unit]))

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 }

const AMOUNT = /^(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[½¼¾]?|[½¼¾])\s*(?![\d.,/-])/

function parseAmount(text: string): number | null {
  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : null
  const last = FRACTIONS[text.slice(-1)]
  const whole = last ? text.slice(0, -1).trim() : text
  return (whole ? Number(whole.replace(',', '.')) : 0) + (last ?? 0)
}

/** Liest eine Zeile wie „500 g Mehl“, „2 Eier“ oder „Salz“. */
export function parseIngredient(line: string): Ingredient | null {
  const text = line.trim().replace(/\s+/g, ' ')
  if (!text) return null
  const match = text.match(AMOUNT)
  const amount = match ? parseAmount(match[1].trim()) : null
  const rest = match ? text.slice(match[0].length) : ''
  if (!amount || !rest) return { name: text, amount: null, unit: '' }

  const [first, ...others] = rest.split(' ')
  const unit = byAlias.get(first.replace(/\.$/, '').toLowerCase())
  if (unit && others.length) return { name: others.join(' '), amount, unit }
  return { name: rest, amount, unit: '' }
}

export function parseIngredients(text: string): Ingredient[] {
  return text.split('\n').flatMap((line) => parseIngredient(line) ?? [])
}

const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, useGrouping: false })

export function formatAmount({ amount, unit }: Pick<Ingredient, 'amount' | 'unit'>): string {
  if (amount === null) return ''
  const label = amount > 1 ? (plurals.get(unit) ?? unit) : unit
  return `${number.format(amount)} ${label}`.trim()
}

export function formatIngredient(ingredient: Ingredient): string {
  return `${formatAmount(ingredient)} ${ingredient.name}`.trim()
}

const BASE: Record<string, { unit: string; factor: number }> = {
  g: { unit: 'g', factor: 1 },
  kg: { unit: 'g', factor: 1000 },
  ml: { unit: 'ml', factor: 1 },
  cl: { unit: 'ml', factor: 10 },
  l: { unit: 'ml', factor: 1000 },
}

/** Fasst gleiche Zutaten zusammen, auch über g/kg und ml/l hinweg. */
export function mergeIngredients(ingredients: Ingredient[]): Ingredient[] {
  const merged = new Map<string, Ingredient>()
  for (const { name, amount, unit } of ingredients) {
    const base = BASE[unit] ?? { unit, factor: 1 }
    const key = [name.toLowerCase(), base.unit, amount === null].join('|')
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, { name, amount: amount === null ? null : amount * base.factor, unit: base.unit })
    } else if (existing.amount !== null && amount !== null) {
      existing.amount += amount * base.factor
    }
  }
  return [...merged.values()]
    .map((i) => {
      if (i.amount === null || i.amount < 1000) return i
      if (i.unit === 'g') return { ...i, amount: i.amount / 1000, unit: 'kg' }
      if (i.unit === 'ml') return { ...i, amount: i.amount / 1000, unit: 'l' }
      return i
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
}
