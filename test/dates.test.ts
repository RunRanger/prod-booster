import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openSince } from '../shared/dates.ts'

test('sagt, seit wann eine Aufgabe offen ist', () => {
  assert.equal(openSince('2026-12-31', '2027-01-01'), 'offen seit gestern')
  assert.equal(openSince('2026-12-28', '2027-01-01'), 'offen seit 28. Dezember')
})
