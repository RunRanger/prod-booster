import assert from 'node:assert/strict'
import { test } from 'node:test'
import { summarizeOpen } from '../shared/lists.ts'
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
