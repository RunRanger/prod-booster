import assert from 'node:assert/strict'
import { test } from 'node:test'
import { UNIT_NAMES } from '../shared/ingredients.ts'
import { UNITS } from '../supabase/functions/_shared/ai.ts'
import { handle, readMeals } from '../supabase/functions/suggest-meals/handler.ts'

const answer = JSON.stringify({
  meals: [
    {
      name: ' Linsen-Curry ', description: 'Mild und cremig.', minutes: 30, calories: 850, protein: -1,
      ingredients: [
        { name: 'Linsen', amount: 250, unit: 'g' },
        { name: 'Salz', amount: null, unit: 'g' },
        { name: 'Zwiebeln', amount: 2, unit: 'Handvoll' },
        { name: '', amount: 1, unit: '' },
      ],
      steps: ['Linsen\n waschen.', '', 3, '20 Minuten kochen.'],
    },
    { name: '', ingredients: [] },
  ],
})

const env = { AI_API_KEY: 'geheim', SUPABASE_URL: 'https://db.test' }

function run({ settings = env as Record<string, string>, body = { rules: 'Nur Vollkornnudeln', wishes: 'vegan', servings: 2, maxMinutes: 20, useUp: ['Spinat', '', 5, 'Milch'] } as unknown, claim = Response.json(true), ai = Response.json({ candidates: [{ content: { parts: [{ text: 'hm', thought: true }, { text: answer }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 } }) } = {}) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (url.endsWith('/add_ai_tokens')) return new Response(null, { status: 204 })
    return url.startsWith('https://db.test') ? claim : ai
  }) as typeof fetch
  const request = new Request('https://fn.test', {
    method: 'POST', headers: { authorization: 'Bearer nutzer', apikey: 'pk' }, body: JSON.stringify(body),
  })
  return { calls, response: handle(request, (name) => settings[name], fetcher) }
}

test('die Einheiten der Funktion passen zur App', () => {
  assert.deepEqual(UNITS, ['', ...UNIT_NAMES])
})

test('übernimmt nur brauchbare Gerichte und Zutaten', () => {
  assert.deepEqual(readMeals(answer), [
    {
      name: 'Linsen-Curry', description: 'Mild und cremig.', minutes: 30, calories: 850, protein: 0,
      ingredients: [
        { name: 'Linsen', amount: 250, unit: 'g' },
        { name: 'Salz', amount: null, unit: '' },
        { name: 'Zwiebeln', amount: 2, unit: '' },
      ],
      instructions: 'Linsen waschen.\n20 Minuten kochen.',
    },
  ])
})

test('fragt Gemini erst nach Prüfung der Anmeldung', async () => {
  const { calls, response } = run()
  assert.equal((await response).status, 200)
  assert.equal((await (await response).json()).meals[0].name, 'Linsen-Curry')
  assert.equal(calls[0].url, 'https://db.test/rest/v1/rpc/claim_ai_request')
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), 'Bearer nutzer')
  assert.match(calls[1].url, /gemini-3\.8-flash:generateContent$/)
  assert.equal(new Headers(calls[1].init.headers).get('x-goog-api-key'), 'geheim')
  const sent = JSON.parse(String(calls[1].init.body)).contents[0].parts[0].text
  assert.match(sent, /höchstens 20 Minuten\nGrundregeln:\nNur Vollkornnudeln\nBald ablaufende Vorräte: Spinat; Milch\nWünsche: vegan/)
  assert.ok(!JSON.stringify(calls[1].init).includes('nutzer'))
  assert.match(calls[2].url, /rpc\/add_ai_tokens$/)
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { input: 100, output: 25 })
})

test('ohne Anmeldung, über dem Limit oder bei falscher Eingabe geht nichts an den Anbieter', async () => {
  const cases = [
    { options: { claim: Response.json({}, { status: 401 }) }, status: 401, error: 'login' },
    { options: { claim: Response.json(false) }, status: 429, error: 'limit' },
    { options: { body: { servings: 0 } }, status: 400, error: 'input' },
    { options: { body: null }, status: 400, error: 'input' },
    { options: { settings: { SUPABASE_URL: 'https://db.test' } }, status: 503, error: 'not_configured' },
  ]
  for (const { options, status, error } of cases) {
    const { calls, response } = run(options)
    assert.equal((await response).status, status)
    assert.deepEqual(await (await response).json(), { error })
    assert.ok(calls.every((call) => call.url.startsWith('https://db.test')))
  }
})

test('Anbieter lässt sich über Einstellungen wechseln', async () => {
  const { calls, response } = run({
    settings: { ...env, AI_PROVIDER: 'openai-compatible', AI_BASE_URL: 'https://ki.test/v1/', AI_MODEL: 'm' },
    ai: Response.json({ choices: [{ message: { content: answer } }] }),
  })
  assert.equal((await response).status, 200)
  assert.equal(calls[1].url, 'https://ki.test/v1/chat/completions')
})

test('leeres Guthaben und Überlastung sind für die App erkennbar', async () => {
  for (const [status, error] of [[402, 'credits'], [429, 'busy'], [503, 'busy'], [500, 'provider']] as const) {
    const { response } = run({ ai: new Response('geheim', { status }) })
    assert.deepEqual(await (await response).json(), { error })
  }
})

test('Fehler des Anbieters verraten keine Einzelheiten', async () => {
  const { response } = run({ ai: new Response('key geheim ungültig', { status: 400 }) })
  assert.equal((await response).status, 502)
  assert.deepEqual(await (await response).json(), { error: 'provider' })
})
