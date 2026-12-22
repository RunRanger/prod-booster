export interface PromptFile {
  mimeType: string
  /** Base64 */
  data: string
}

export interface Prompt {
  system: string
  user: string
  files?: PromptFile[]
  /** JSON-Schema der erwarteten Antwort */
  schema: Record<string, unknown>
}

export interface Config {
  apiKey: string
  model?: string
  baseUrl?: string
}

export interface Answer {
  /** JSON-Text nach dem Schema des Prompts */
  text: string
  /** Vom Anbieter gemeldeter Verbrauch in Tokens */
  input: number
  output: number
}

type Provider = (prompt: Prompt, config: Config, fetcher: typeof fetch) => Promise<Answer>

/** Ablehnung durch den Anbieter mit einem Code, den die App erklären kann */
export class ProviderError extends Error {
  code: 'credits' | 'busy' | 'provider'
  constructor(status: number, body: string) {
    super(`Anbieter antwortet mit ${status}: ${body.slice(0, 500)}`)
    this.code = status === 402 ? 'credits' : status === 429 || status === 503 ? 'busy' : 'provider'
  }
}

async function post(fetcher: typeof fetch, url: string, headers: Record<string, string>, body: unknown) {
  const response = await fetcher(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) throw new ProviderError(response.status, await response.text())
  return response.json()
}

const gemini: Provider = async ({ system, user, files = [], schema }, { apiKey, model = 'gemini-3.8-flash' }, fetcher) => {
  const data = await post(
    fetcher,
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { 'x-goog-api-key': apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [...files.map((file) => ({ inlineData: file })), { text: user }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    },
  )
  const parts: { text?: string; thought?: boolean }[] = data.candidates?.[0]?.content?.parts ?? []
  const usage = data.usageMetadata ?? {}
  return {
    text: parts.filter((part) => !part.thought).map((part) => part.text ?? '').join(''),
    input: usage.promptTokenCount ?? 0,
    output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
  }
}

function openaiFile({ mimeType, data }: PromptFile) {
  const url = `data:${mimeType};base64,${data}`
  return mimeType === 'application/pdf'
    ? { type: 'file', file: { filename: 'beleg.pdf', file_data: url } }
    : { type: 'image_url', image_url: { url } }
}

/** Passt zu allen Diensten mit OpenAI-kompatibler Schnittstelle, z. B. OpenAI, Mistral oder OpenRouter. */
const openaiCompatible: Provider = async ({ system, user, files = [], schema }, { apiKey, model, baseUrl }, fetcher) => {
  if (!model || !baseUrl) throw new Error('AI_MODEL und AI_BASE_URL fehlen')
  const data = await post(
    fetcher,
    `${baseUrl.replace(/\/$/, '')}/chat/completions`,
    { authorization: `Bearer ${apiKey}` },
    {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: files.length ? [...files.map(openaiFile), { type: 'text', text: user }] : user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
    },
  )
  return {
    text: data.choices?.[0]?.message?.content ?? '',
    input: data.usage?.prompt_tokens ?? 0,
    output: data.usage?.completion_tokens ?? 0,
  }
}

export const providers: Record<string, Provider> = { gemini, 'openai-compatible': openaiCompatible }
