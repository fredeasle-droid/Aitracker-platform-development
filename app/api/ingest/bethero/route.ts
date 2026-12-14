import { isValidIngestToken, saveBetHeroCatalog, saveBetHeroBrowserLists, type BrowserFilterList, type BetHeroCatalogEntry } from '@/lib/bethero-ingest'
import { recordBetHeroStatus } from '@/lib/bethero-cookie'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_BODY_BYTES = 8_000_000
const MAX_LISTS = 40
const MAX_MESSAGES_PER_LIST = 2000

function isBrowserList(value: unknown): value is BrowserFilterList {
  if (!value || typeof value !== 'object') return false
  const { code, messages } = value as { code?: unknown; messages?: unknown }
  return typeof code === 'string' && /^[a-z]{2}$/i.test(code) && Array.isArray(messages) && messages.length <= MAX_MESSAGES_PER_LIST && messages.every((message) => message && typeof message === 'object' && (typeof (message as { b64?: unknown }).b64 === 'string' || typeof (message as { text?: unknown }).text === 'string'))
}
const CORS = {
  'Access-Control-Allow-Origin': 'https://betherosports.com',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  Vary: 'Origin',
}

const reply = (body: string, status: number) => new Response(body, { status, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } })

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}

export async function POST(request: Request) {
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) return reply('For stor', 413)

  let body: { token?: unknown; lists?: unknown; catalog?: unknown }
  try {
    body = JSON.parse(text)
  } catch {
    return reply('Ugyldig JSON', 400)
  }
  if (!isValidIngestToken(body.token)) return reply('Forkert nøgle', 401)
  if (!Array.isArray(body.lists)) return reply('Gammel version af userscriptet. Opdater det fra BetTracker.', 426)
  const lists = body.lists.slice(0, MAX_LISTS).filter(isBrowserList)
  if (lists.length === 0) return reply('Ingen gyldige filterlister', 400)

  try {
    const { rowCount, summary } = await saveBetHeroBrowserLists(lists)
    const catalog = Array.isArray(body.catalog) ? body.catalog.filter((entry): entry is BetHeroCatalogEntry => Boolean(entry && typeof entry === 'object' && typeof (entry as BetHeroCatalogEntry).name === 'string')) : []
    if (catalog.length) await saveBetHeroCatalog(catalog)
    await recordBetHeroStatus(`OK (fra browser): ${summary}`)
    return reply(`gemt, ${rowCount} rækker. ${summary}`, 200)
  } catch (error) {
    console.error('[bethero-ingest] failed', error)
    return reply('Kunne ikke gemme', 500)
  }
}
