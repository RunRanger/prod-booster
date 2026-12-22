import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handle } from '../supabase/functions/scan-stock/handler.ts'

const photo = { mimeType: 'image/jpeg', data: 'QUJD' }

function run(body: unknown, items: unknown = [
  { name: 'Milch', amount: 2, unit: 'l', bestBefore: '2026-12-30', shelfLifeDays: null },
  { name: 'Senf', amount: null, unit: '', bestBefore: '2026-02-31', shelfLifeDays: 90 },
]) {
  const calls: { url: string; body: any }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) })
    if (url.startsWith('https://db.test')) return Response.json(true)
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] })
  }) as typeof fetch
  const env: Record<string, string> = { AI_API_KEY: 'geheim', SUPABASE_URL: 'https://db.test' }
  const request = new Request('https://fn.test', { method: 'POST', body: JSON.stringify(body) })
  return { calls, response: handle(request, (name) => env[name], fetcher) }
}

test('schickt Bilder und bekannte Namen an den Anbieter und liefert Artikel', async () => {
  const { calls, response } = run({ kind: 'receipt', files: [photo], knownNames: ['Milch', 3] })
  assert.deepEqual(await (await response).json(), {
    items: [
      { name: 'Milch', amount: 2, unit: 'l', bestBefore: '2026-12-30', shelfLifeDays: null },
      { name: 'Senf', amount: null, unit: '', bestBefore: null, shelfLifeDays: 90 },
    ],
  })
  const { contents, systemInstruction } = calls[1].body
  assert.deepEqual(contents[0].parts, [{ inlineData: photo }, { text: 'Bekannte Namen: Milch' }])
  assert.match(systemInstruction.parts[0].text, /Kassenbon/)
})

test('ein Bild ohne Lebensmittel ist kein Fehler', async () => {
  const response = await run({ kind: 'shelf', files: [photo] }, []).response
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { items: [] })
})

test('falsche Eingaben erreichen weder Datenbank noch Anbieter', async () => {
  for (const body of [
    { kind: 'toString', files: [photo] },
    { kind: 'receipt', files: [] },
    { kind: 'receipt', files: Array(5).fill(photo) },
    { kind: 'receipt', files: [{ mimeType: 'text/html', data: 'QUJD' }] },
    { kind: 'receipt', files: [{ mimeType: 'image/png', data: 'x'.repeat(12_000_001) }] },
  ]) {
    const { calls, response } = run(body)
    assert.equal((await response).status, 400)
    assert.equal(calls.length, 0)
  }
})
