export interface Prompt {
  system: string
  user: string
  /** JSON-Schema der erwarteten Antwort */
  schema: Record<string, unknown>
}

export interface Config {
  apiKey: string
  model?: string
  baseUrl?: string
}

/** Schickt den Prompt an einen Anbieter und gibt dessen Antwort als JSON-Text zurück. */
type Provider = (prompt: Prompt, config: Config, fetcher: typeof fetch) => Promise<string>

async function post(fetcher: typeof fetch, url: string, headers: Record<string, string>, body: unknown) {
  const response = await fetcher(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) throw new Error(`Anbieter antwortet mit ${response.status}: ${(await response.text()).slice(0, 500)}`)
  return response.json()
}

const gemini: Provider = async ({ system, user, schema }, { apiKey, model = 'gemini-3.8-flash' }, fetcher) => {
  const data = await post(
    fetcher,
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { 'x-goog-api-key': apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    },
  )
  const parts: { text?: string; thought?: boolean }[] = data.candidates?.[0]?.content?.parts ?? []
  return parts.filter((part) => !part.thought).map((part) => part.text ?? '').join('')
}

/** Passt zu allen Diensten mit OpenAI-kompatibler Schnittstelle, z. B. OpenAI, Mistral oder OpenRouter. */
const openaiCompatible: Provider = async ({ system, user, schema }, { apiKey, model, baseUrl }, fetcher) => {
  if (!model || !baseUrl) throw new Error('AI_MODEL und AI_BASE_URL fehlen')
  const data = await post(
    fetcher,
    `${baseUrl.replace(/\/$/, '')}/chat/completions`,
    { authorization: `Bearer ${apiKey}` },
    {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'meals', strict: true, schema } },
    },
  )
  return data.choices?.[0]?.message?.content ?? ''
}

export const providers: Record<string, Provider> = { gemini, 'openai-compatible': openaiCompatible }
