import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeExpiring, guessBestBefore, isExpiring, leftAfter, toUseUp, usedUpBy } from '../shared/expiry.ts'
import { parseIngredients } from '../shared/ingredients.ts'
import type { StockItem } from '../shared/types.ts'

const TODAY = '2026-12-22'
const guess = (name: string, unit = '') => guessBestBefore({ name, unit }, TODAY)
const item = (name: string, bestBefore: string | null, amount: number | null = 1): StockItem =>
  ({ id: 1, name, amount, unit: '', needsCheck: false, bestBefore, bestBeforeEstimated: true })

test('schätzt die Haltbarkeit nur für Frisches', () => {
  assert.equal(guess('Rinderhackfleisch'), '2026-12-24')
  assert.equal(guess('Hähnchenbrust'), '2026-12-25')
  assert.equal(guess('Milch'), '2026-12-29')
  assert.equal(guess('Eier'), '2027-01-12')
  for (const name of ['Himalaya-Reis', 'Vollkornnudeln', 'Kokosmilch', 'Tiefkühlspinat', 'Weizenmehl', 'Haferflocken', 'Salz']) {
    assert.equal(guess(name), null, name)
  }
  assert.equal(guess('Tomaten', 'Dose'), null)
})

test('nennt, was am Tag der Mahlzeit noch gut ist und kurz danach abläuft', () => {
  const stock = [
    item('Käse', '2026-12-28'), item('Lachs', '2026-12-24'), item('Joghurt', '2026-12-29'), item('Milch', '2026-12-23'),
    item('Spinat', '2026-12-24', 0), item('Reis', null),
  ]
  assert.deepEqual(toUseUp(stock, '2026-12-24').map((i) => i.name), ['Lachs', 'Käse'])
  assert.equal(isExpiring(item('Milch', '2026-12-01'), TODAY), true)
  assert.deepEqual(usedUpBy(parseIngredients('200 g lachs\nSalz'), stock).map((i) => i.name), ['Lachs'])
  assert.equal(describeExpiring(item('Lachs', '2026-12-24', null)), 'Lachs, MHD ca. 24. Dez.')
})

test('zieht ab, was frühere Mahlzeiten verbrauchen', () => {
  const stock = [
    { ...item('Hackfleisch', '2026-12-24', 1000), unit: 'g' },
    { ...item('Lachs', '2026-12-24', 250), unit: 'g' },
    { ...item('Spinat', '2026-12-25', 1), unit: 'Packung' },
    item('Petersilie', '2026-12-25', null),
    { ...item('Milch', '2026-12-25', 1000), unit: 'ml' },
    item('Tomaten', '2026-12-25', 4),
  ]
  const left = (lines: string) => leftAfter(stock, parseIngredients(lines)).map((i) => [i.name, i.amount])
  // Teilmengen summieren sich über mehrere Mahlzeiten, Einheiten werden umgerechnet.
  assert.deepEqual(left('0,3 kg hackfleisch\n300 g Hackfleisch\n300 g Lachs\n200 g Spinat\nPetersilie\n0,5 l Milch\n4 Tomate'), [
    ['Hackfleisch', 400], ['Milch', 500],
  ])
  assert.equal(leftAfter(stock, []).length, stock.length)
  assert.equal(stock[0].amount, 1000)
})
