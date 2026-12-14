import WebSocket from 'ws'
import { zstdDecompressSync } from 'node:zlib'
import { decode as decodeMsgpack, encode as encodeMsgpack } from '@msgpack/msgpack'

export const BETHERO_SOURCE = 'bethero'

const MAX_FEED_ROWS = 10000
export const COUNTRY_ROWS = 10000
const SOCKET_HEADERS = { Origin: 'https://betherosports.com', 'User-Agent': 'Mozilla/5.0' }
const SETTLE_AFTER_ROWS_MS = 1500

const socketUrl = (rows: number) =>
  `wss://ws-prematch.betherosports.com/ws/surebets?format=msgpack&compress=zstd&pin=1&formulas=2&view=1&sort=profit-desc&rows=${rows}&touch=1`

export type BetHeroFetchOptions = { filterId?: string; rows?: number; waitMs?: number }

const PREVIEW_COUNTRY_FILTERS = { se: 'xaRF3JYn', dk: 'KigpDKRV', de: 'HzrkIILe', es: 'w5oJDnq7', fi: 'JXI30yZV', it: 'Rw1kStih', fr: 'MfarXJWW', tr: 'a1A00N5P', hu: 'ZTjBVbYj', pt: 't1j5hAUs', nl: 'xQr19zU2', ar: 'ARf18uem', mx: 'jV6eQiiQ', br: 'tdIdD340', cz: '48F9zKtZ', hr: 't2O91TF4', gr: 'C6JqHqF2', at: 'oop55gSS', sk: 'HZWBNp0z', ch: 'piJC9nKk', gb: 'YCvtP1MM', be: 'Em8EW0eE' }

/** BETHERO_COUNTRY_FILTERS is a JSON map of country code to the id of a saved Bet Hero filter, e.g. {"dk":"zOUILG38","se":"abc123"}. */
export function getCountryFilters(): Record<string, string> {
  try {
    const parsed = JSON.parse(process.env.BETHERO_COUNTRY_FILTERS ?? JSON.stringify(PREVIEW_COUNTRY_FILTERS))
    return Object.fromEntries(Object.entries(parsed).filter(([, id]) => typeof id === 'string' && id)) as Record<string, string>
  } catch {
    return {}
  }
}

function subscribeMessage(filterId: string | undefined, rows: number) {
  return encodeMsgpack({
    filters: filterId ? [filterId] : [],
    ping: Date.now(),
    view: {
      sort: 'profit-desc',
      rows,
      search: null,
      exhaustive: true,
      group: null,
      pin_leagues: null,
      pin_events: null,
      hide: [],
      id: 1,
    },
  })
}

function toBuffer(data: WebSocket.RawData) {
  if (Buffer.isBuffer(data)) return data
  if (Array.isArray(data)) return Buffer.concat(data)
  return Buffer.from(data)
}

function decodeBinaryMessage(data: WebSocket.RawData): unknown {
  const buffer = toBuffer(data)
  try {
    return decodeMsgpack(zstdDecompressSync(buffer))
  } catch {
    return decodeMsgpack(buffer)
  }
}

export class BetHeroSessionError extends Error {}

function hasRows(message: unknown) {
  if (Array.isArray(message)) return message.length > 0
  if (!message || typeof message !== 'object') return false
  return Object.values(message).some((value) => Array.isArray(value) && value.length > 0)
}

function describeValue(value: unknown, depth = 0): string {
  if (Array.isArray(value)) return `liste(${value.length})`
  if (value && typeof value === 'object') {
    if (depth >= 1) return 'objekt'
    return `{${Object.entries(value).map(([key, inner]) => `${key}: ${describeValue(inner, depth + 1)}`).join(', ')}}`
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return typeof value
}

export function describeBetHeroMessages(messages: unknown[]) {
  if (messages.length === 0) return 'Bet Hero sendte ingen beskeder inden for 8 sekunder.'
  const shapes = messages.slice(0, 4).map((message) => describeValue(message))
  return `Bet Hero sendte ${messages.length} beskeder: ${shapes.join(' | ')}`.slice(0, 400)
}

export function fetchBetHeroMessages(cookie: string, options: BetHeroFetchOptions = {}) {
  const { filterId, rows = MAX_FEED_ROWS, waitMs = 8000 } = options
  return new Promise<unknown[]>((resolve, reject) => {
    const messages: unknown[] = []
    const socket = new WebSocket(socketUrl(rows), { headers: { ...SOCKET_HEADERS, Cookie: cookie }, handshakeTimeout: 10_000 })
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    let done = false

    const finish = (error?: Error) => {
      if (done) return
      done = true
      clearTimeout(deadline)
      clearTimeout(settleTimer)
      socket.removeAllListeners()
      socket.on('error', () => {})
      socket.terminate()
      if (error) reject(error)
      else resolve(messages)
    }

    const deadline = setTimeout(() => finish(), waitMs)

    socket.on('unexpected-response', (_request, response) => {
      if (response.statusCode === 401 || response.statusCode === 403) finish(new BetHeroSessionError('Bet Hero-sessionen er udløbet'))
      else finish(new Error(`Bet Hero svarede ${response.statusCode}`))
    })
    socket.on('open', () => socket.send(subscribeMessage(filterId, rows)))
    socket.on('error', (error) => finish(error))
    socket.on('close', () => finish())
    socket.on('message', (data, isBinary) => {
      let message: unknown
      try {
        if (isBinary) {
          message = decodeBinaryMessage(data)
        } else {
          const text = data.toString()
          if (text === 'Unauthorized') return finish(new BetHeroSessionError('Bet Hero-sessionen er udløbet'))
          message = JSON.parse(text)
        }
      } catch {
        messages.push(`ukendt format (${toBuffer(data).length} bytes)`)
        return
      }
      messages.push(message)
      if (hasRows(message)) {
        clearTimeout(settleTimer)
        settleTimer = setTimeout(() => finish(), SETTLE_AFTER_ROWS_MS)
      }
    })
  })
}

/** With BETHERO_COUNTRY_FILTERS set, fetches the top rows of every country filter; otherwise the plain unfiltered feed. */
export async function fetchBetHeroAllMessages(cookie: string) {
  const filters = Object.values(getCountryFilters())
  if (filters.length === 0) return fetchBetHeroMessages(cookie)
  const results: unknown[][] = []
  for (let i = 0; i < filters.length; i += 4) {
    const batch = filters.slice(i, i + 4)
    results.push(...(await Promise.all(batch.map((filterId) => fetchBetHeroMessages(cookie, { filterId, rows: COUNTRY_ROWS })))))
  }
  return results.flat()
}

/** One complete list per country filter. A filter whose connection fails is left out so its previous list stays. */
export async function fetchBetHeroFilterLists(cookie: string) {
  const entries = Object.entries(getCountryFilters())
  const lists: { code: string; messages: unknown[] }[] = []
  let sessionError: BetHeroSessionError | null = null
  for (let i = 0; i < entries.length; i += 4) {
    const batch = entries.slice(i, i + 4)
    const results = await Promise.all(
      batch.map(([code, filterId]) =>
        fetchBetHeroMessages(cookie, { filterId, rows: COUNTRY_ROWS })
          .then((messages) => ({ code, messages }))
          .catch((error) => {
            if (error instanceof BetHeroSessionError) sessionError = error
            return null
          }),
      ),
    )
    for (const result of results) if (result && result.messages.some(hasRows)) lists.push(result)
  }
  if (lists.length === 0 && sessionError) throw sessionError
  return lists
}
