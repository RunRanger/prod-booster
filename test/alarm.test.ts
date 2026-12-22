import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alarmKey, nextChange, ringing } from '../client/info/alarm.ts'
import { at } from '../shared/dates.ts'
import type { Meal } from '../shared/types.ts'

const lunch: Meal = { id: 1, date: '2026-12-22', time: '12:00', name: 'Essen', done: false, ingredients: [], instructions: '' }
const start = at(lunch.date, lunch.time).getTime()

test('läutet genau eine Minute ab der eingetragenen Uhrzeit', () => {
  assert.deepEqual(ringing([lunch], start - 1, []), [])
  assert.deepEqual(ringing([lunch], start, []), [lunch])
  assert.deepEqual(ringing([lunch], start + 59_999, []), [lunch])
  assert.deepEqual(ringing([lunch], start + 60_000, []), [])
})

test('Schließen und Abhaken beenden das Läuten, Verschieben startet es neu', () => {
  const dismissed = [alarmKey(lunch)]
  assert.deepEqual(ringing([lunch], start, dismissed), [])
  assert.deepEqual(ringing([{ ...lunch, done: true }], start, []), [])
  const moved = { ...lunch, time: '12:30' }
  assert.deepEqual(ringing([moved], start + 30 * 60_000, dismissed), [moved])
})

test('kennt den nächsten Wechsel', () => {
  assert.equal(nextChange([lunch], start - 5000), start)
  assert.equal(nextChange([lunch], start), start + 60_000)
  assert.equal(nextChange([lunch], start + 60_000), Infinity)
})
