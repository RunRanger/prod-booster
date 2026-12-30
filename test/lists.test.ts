import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isUpcoming, summarizeOpen } from '../shared/lists.ts'
import type { ShoppingList } from '../shared/types.ts'

const list = (...items: [string, boolean][]): ShoppingList => ({
  id: 1, name: 'Einkauf', tasks: [],
  items: items.map(([name, done], id) => ({ id, name, done, amount: 2, unit: 'Dose' })),
})

test('fasst zusammen, was auf einer Liste noch offen ist', () => {
  assert.deepEqual(summarizeOpen(list(['Mais', false], ['Bohnen', true], ['Tomaten', false])), {
    count: '2 offen', items: '2 Dosen Mais · 2 Dosen Tomaten',
  })
  assert.deepEqual(summarizeOpen(list(['Mais', true])), { count: 'Alles erledigt', items: '' })
  assert.deepEqual(summarizeOpen(list()), { count: 'Leer', items: '' })
})

test('erkennt Listen, deren Einkauf noch ansteht', () => {
  const withTask = (date: string, done: boolean): ShoppingList =>
    ({ ...list(['Mais', false]), tasks: [{ id: 1, title: 'Einkaufen', date, done }] })
  assert.equal(isUpcoming(withTask('2026-12-30', false), '2026-12-30'), true)
  assert.equal(isUpcoming(withTask('2026-12-31', true), '2026-12-30'), false)
  assert.equal(isUpcoming(withTask('2026-12-29', false), '2026-12-30'), false)
  assert.equal(isUpcoming(list(['Mais', false]), '2026-12-30'), false)
})
