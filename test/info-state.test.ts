import assert from 'node:assert/strict'
import { test } from 'node:test'
import { currentView, initialState, navigate, tick } from '../client/info/state.ts'
import { at } from '../shared/dates.ts'
import type { Meal } from '../shared/types.ts'

const DAY = '2026-12-22'
const meal = (id: number, time: string, extra: Partial<Meal> = {}): Meal => ({
  id, date: DAY, time, name: `Essen ${id}`, done: false, ingredients: [], instructions: '', ...extra,
})
const lunch = meal(1, '12:00')
const dinner = meal(2, '18:30')
const meals = [lunch, dinner]
const clock = (time: string) => at(DAY, time)
const page = (state: Parameters<typeof currentView>[0], time: string) => currentView(state, clock(time)).page

test('zeigt den Tag genau 30 Minuten vor der Mahlzeit', () => {
  const start = initialState(clock('11:00'))
  assert.equal(tick(start, clock('11:29'), meals), start)
  const shown = tick(start, clock('11:30'), meals)
  assert.deepEqual(currentView(shown, clock('11:30')), { page: 'meals', date: DAY })
})

test('eigene Navigation schaltet die Automatik bis zur nächsten Mahlzeit ab', () => {
  let state = tick(initialState(clock('11:30')), clock('11:30'), meals)
  state = navigate(state, { page: 'dashboard' }, clock('11:35'), meals)
  state = tick(state, clock('11:36'), meals)
  assert.equal(page(state, '11:36'), 'dashboard')
  state = tick(state, clock('18:00'), meals)
  assert.equal(page(state, '18:00'), 'meals')
})

test('kehrt eine Stunde nach der Mahlzeit zur letzten Seite zurück', () => {
  let state = navigate(initialState(clock('10:00')), { page: 'tasks', date: null }, clock('10:00'), meals)
  state = tick(state, clock('11:30'), meals)
  assert.equal(page(state, '11:30'), 'meals')
  state = tick(state, clock('12:59'), meals)
  assert.equal(page(state, '12:59'), 'meals')
  state = tick(state, clock('13:00'), meals)
  assert.equal(page(state, '13:00'), 'tasks')
})

test('abgehakte Mahlzeiten lösen nicht aus, Abhaken schließt die Ansicht nicht', () => {
  const start = initialState(clock('11:30'))
  assert.equal(tick(start, clock('11:30'), [{ ...lunch, done: true }]), start)
  const shown = tick(start, clock('11:30'), meals)
  assert.equal(tick(shown, clock('11:40'), [{ ...lunch, done: true }, dinner]), shown)
})

test('zwei Mahlzeiten zur selben Zeit lösen nur einmal aus', () => {
  const both = [lunch, meal(3, '12:00')]
  let state = tick(initialState(clock('11:30')), clock('11:30'), both)
  state = navigate(state, { page: 'dashboard' }, clock('11:31'), both)
  assert.equal(tick(state, clock('11:32'), both), state)
})

test('verschobene Mahlzeit löst erneut aus, gelöschte blendet aus', () => {
  let state = tick(initialState(clock('11:30')), clock('11:30'), meals)
  assert.equal(tick(state, clock('11:31'), [dinner]).auto, null)
  state = tick(state, clock('11:31'), [{ ...lunch, time: '14:00' }])
  assert.equal(state.auto, null)
  state = tick(state, clock('13:30'), [{ ...lunch, time: '14:00' }])
  assert.equal(page(state, '13:30'), 'meals')
})

test('Mahlzeit kurz nach Mitternacht zeigt deren Tag', () => {
  const late = [meal(4, '00:15', { date: '2026-12-23' })]
  const state = tick(initialState(clock('23:45')), clock('23:45'), late)
  assert.deepEqual(currentView(state, clock('23:45')), { page: 'meals', date: '2026-12-23' })
})

test('ein ausgewählter Tag fällt am nächsten Kalendertag auf heute zurück', () => {
  const state = navigate(initialState(clock('10:00')), { page: 'tasks', date: '2026-12-24' }, clock('10:00'), meals)
  assert.deepEqual(currentView(state, clock('23:59')), { page: 'tasks', date: '2026-12-24' })
  assert.deepEqual(currentView(state, at('2026-12-23')), { page: 'tasks', date: null })
})
