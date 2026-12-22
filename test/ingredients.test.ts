import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatIngredient, mergeIngredients, parseIngredient, parseIngredients } from '../shared/ingredients.ts'

test('liest Menge, Einheit und Name', () => {
  const cases: [string, number | null, string, string][] = [
    ['500 g Mehl', 500, 'g', 'Mehl'],
    ['100g Butter', 100, 'g', 'Butter'],
    ['1,5 l Milch', 1.5, 'l', 'Milch'],
    ['2 Eier', 2, '', 'Eier'],
    ['2 große Zwiebeln', 2, '', 'große Zwiebeln'],
    ['3 Dosen Tomaten', 3, 'Dose', 'Tomaten'],
    ['1/2 Bund Petersilie', 0.5, 'Bund', 'Petersilie'],
    ['1½ TL Zimt', 1.5, 'TL', 'Zimt'],
    ['2 Pck. Hefe', 2, 'Packung', 'Hefe'],
    ['Salz', null, '', 'Salz'],
    ['2-3 Karotten', null, '', '2-3 Karotten'],
    ['1 Glas', 1, '', 'Glas'],
    ['500', null, '', '500'],
  ]
  for (const [line, amount, unit, name] of cases) {
    assert.deepEqual(parseIngredient(line), { amount, unit, name }, line)
  }
  assert.equal(parseIngredient('   '), null)
})

test('formatierte Zutaten lassen sich wieder einlesen', () => {
  const text = '500 g Mehl\n1,5 l Milch\n3 Dosen Tomaten\n2 Eier\nSalz'
  assert.equal(parseIngredients(text).map(formatIngredient).join('\n'), text)
})

test('fasst gleiche Zutaten zusammen', () => {
  const merged = mergeIngredients(
    parseIngredients('500 g Mehl\n2 Eier\nSalz\n1 kg mehl\n3 Eier\nSalz\n200 ml Milch\n1 EL Milch'),
  )
  assert.deepEqual(merged.map(formatIngredient), ['5 Eier', '1,5 kg Mehl', '200 ml Milch', '1 EL Milch', 'Salz'])
})
