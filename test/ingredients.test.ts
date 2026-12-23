import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatIngredient, mergeIngredients, missingFromList, parseIngredient, parseIngredients, parseQuantity, splitByStock,
} from '../shared/ingredients.ts'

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

test('liest eine Menge ohne Namen', () => {
  assert.deepEqual(parseQuantity('500g'), { amount: 500, unit: 'g' })
  assert.deepEqual(parseQuantity('2 Dosen'), { amount: 2, unit: 'Dose' })
  assert.deepEqual(parseQuantity('3'), { amount: 3, unit: '' })
  assert.deepEqual(parseQuantity(' '), { amount: null, unit: '' })
  assert.equal(parseQuantity('viel'), undefined)
})

test('verrechnet den Bedarf mit dem Bestand', () => {
  const item = (name: string, amount: number | null, unit = '', needsCheck = false) =>
    ({ id: 1, name, amount, unit, needsCheck, bestBefore: null, bestBeforeEstimated: false })
  const { missing, covered } = splitByStock(
    parseIngredients('1 kg Mehl\n0,5 kg Mehl\n1 Karotte\nSalz\n1 l Milch\n2 Dosen Mais\n200 g Reis\nPfeffer\n100 g Käse'),
    [
      item('mehl', 600, 'g'), item('Karotten', 5), item('Salz', 300, 'g'), item('Milch', 1000, 'ml'),
      item('Mais', 300, 'g'), item('Reis', null), item('Pfeffer', 0), item('Käse', null, '', true),
    ],
  )
  assert.deepEqual(missing.map(formatIngredient), ['100 g Käse', '2 Dosen Mais', '900 g Mehl', 'Pfeffer'])
  assert.deepEqual(covered.map(formatIngredient), ['1 Karotte', '1 l Milch', '200 g Reis', 'Salz'])
})

test('nennt, was weder im Bestand noch auf der Liste ist', () => {
  const stock = [{ id: 1, name: 'Mehl', amount: 200, unit: 'g', needsCheck: false, bestBefore: null, bestBeforeEstimated: false }]
  const missing = missingFromList(
    parseIngredients('1,5 kg Mehl\n1 l Milch\n6 Eier\n200 g Reis\nSalz\n2 Zwiebeln'),
    stock,
    parseIngredients('0,5 kg Mehl\n500 ml Milch\n600 ml Milch\n4 Eier\n1 Packung Reis\nZwiebeln'),
  )
  assert.deepEqual(missing.map(formatIngredient), ['2 Eier', '800 g Mehl', 'Salz'])
})
