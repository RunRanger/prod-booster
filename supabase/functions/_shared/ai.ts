import { type Prompt, ProviderError, providers } from './providers.ts'

/** Dieselben Einheiten wie in shared/ingredients.ts; ein Test hält beide Listen gleich. */
export const UNITS = [
  '', 'g', 'kg', 'ml', 'cl', 'l', 'EL', 'TL', 'Prise', 'Stück', 'Dose', 'Packung', 'Bund', 'Zehe', 'Scheibe',
  'Becher', 'Glas', 'Flasche', 'Tasse',
]

export interface Ingredient {
  name: string
  amount: number | null
  unit: string
}

export const INGREDIENT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'amount', 'unit'],
  properties: {
    name: { type: 'string', description: 'Zutat ohne Menge, Einheit und Marke' },
    amount: { type: ['number', 'null'], description: 'Menge in der Einheit, null wenn unbekannt oder „nach Geschmack“' },
    unit: { type: 'string', enum: UNITS, description: 'Leer bei Stückzahlen wie „2 Eier“' },
  },
}

export const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
export const integer = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : null

/** Übernimmt aus der Antwort des Modells nur, was in die Datenbank passt. */
export function readIngredients(value: unknown, max: number): Ingredient[] {
  return (Array.isArray(value) ? value : []).slice(0, max).flatMap((item) => {
    const name = text(item?.name, 200)
    const amount = typeof item?.amount === 'number' && item.amount > 0 && item.amount < 1e6 ? item.amount : null
    if (!name) return []
    return [{ name, amount, unit: amount !== null && UNITS.includes(item.unit) ? (item.unit as string) : '' }]
  })
}

export type Env = (name: string) => string | undefined

/**
 * Rahmen für alle KI-Funktionen: Einstellungen, Eingabe, Anmeldung und Tageslimit prüfen, dann erst den Anbieter fragen.
 * `prepare` gibt null zurück, wenn die Eingabe nicht passt. `read` wirft oder gibt null zurück, wenn die Antwort nicht passt.
 */
export async function handleAi(
  request: Request,
  env: Env,
  fetcher: typeof fetch,
  prepare: (body: Record<string, unknown>) => Prompt | null,
  read: (answer: string) => unknown,
): Promise<Response> {
  // Geschützt wird über das Token im Authorization-Header, das ein Browser nie von selbst mitschickt.
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST',
    'access-control-allow-headers': request.headers.get('access-control-request-headers') ?? '*',
  }
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors })

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return reply(405, { error: 'method' })

  const provider = providers[env('AI_PROVIDER') || 'gemini']
  const apiKey = env('AI_API_KEY')
  if (!provider || !apiKey) return reply(503, { error: 'not_configured' })

  const body = await request.json().catch(() => null)
  const prompt = body && typeof body === 'object' ? prepare(body) : null
  if (!prompt) return reply(400, { error: 'input' })

  // Die Datenbank prüft das Token des Nutzers und zählt die Anfrage. Ohne Anmeldung geht es hier nicht weiter.
  const database = (name: string, args: unknown) =>
    fetcher(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: request.headers.get('apikey') ?? '',
        authorization: request.headers.get('authorization') ?? '',
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
    })
  const claim = await database('claim_ai_request', {})
  if (claim.status === 401 || claim.status === 403) return reply(401, { error: 'login' })
  if (!claim.ok) {
    console.error('claim_ai_request', claim.status, await claim.text())
    return reply(502, { error: 'database' })
  }
  if ((await claim.json()) !== true) return reply(429, { error: 'limit' })

  try {
    const answer = await provider(
      prompt,
      { apiKey, model: env('AI_MODEL') || undefined, baseUrl: env('AI_BASE_URL') || undefined },
      fetcher,
    )
    // Der Verbrauch ist nur zur Anzeige. Fehlt er einmal, soll die Antwort trotzdem ankommen.
    await database('add_ai_tokens', { input: answer.input, output: answer.output }).catch(console.error)
    const result = read(answer.text)
    if (!result) throw new Error('Antwort enthält nichts Brauchbares')
    return reply(200, result)
  } catch (error) {
    console.error(error)
    return reply(502, { error: error instanceof ProviderError ? error.code : 'provider' })
  }
}
