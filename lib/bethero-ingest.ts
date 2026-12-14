import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { zstdDecompressSync } from 'node:zlib'
import { decode as decodeMsgpack } from '@msgpack/msgpack'
import { eq, inArray } from 'drizzle-orm'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sourceSnapshots } from '@/lib/db/schema'
import { getCountryFilters } from '@/lib/scrapers/bethero'

export const BETHERO_SNAPSHOT_SOURCE = 'bethero'
export const BETHERO_CATALOG_SOURCE = 'bethero-catalog'

export type BetHeroCatalogEntry = { name: string; country?: string; category?: string }
export const BETHERO_SOCKET_URL =
  'wss://ws-prematch.betherosports.com/surebets?format=msgpack&compress=zstd&pin=1&formulas=2&view=1&sort=event-asc&rows=100&touch=1'

export type BrowserMessage = { b64?: string; text?: string }

export function ingestToken() {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error('BETTER_AUTH_SECRET mangler')
  return createHmac('sha256', secret).update('bethero-ingest-v1').digest('hex')
}

export function isValidIngestToken(candidate: unknown) {
  if (typeof candidate !== 'string') return false
  const expected = Buffer.from(ingestToken())
  const given = Buffer.from(candidate)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

function decodeBrowserMessage(message: BrowserMessage): unknown {
  if (typeof message.text === 'string') {
    try {
      return JSON.parse(message.text)
    } catch {
      return message.text.slice(0, 200)
    }
  }
  if (typeof message.b64 !== 'string') return null
  const buffer = Buffer.from(message.b64, 'base64')
  try {
    return decodeMsgpack(zstdDecompressSync(buffer))
  } catch {
    try {
      return decodeMsgpack(buffer)
    } catch {
      return `ukendt format (${buffer.length} bytes)`
    }
  }
}

const jsonSafe = (_key: string, value: unknown) => (typeof value === 'bigint' ? value.toString() : value)

export function firstRows(messages: unknown[], limit = 2) {
  const rows: unknown[] = []
  for (const message of messages) {
    if (Array.isArray(message)) {
      rows.push(...message.slice(0, limit - rows.length))
    } else if (message && typeof message === 'object') {
      for (const value of Object.values(message)) {
        if (Array.isArray(value)) rows.push(...value.slice(0, limit - rows.length))
        if (rows.length >= limit) return rows
      }
    }
    if (rows.length >= limit) return rows
  }
  return rows
}

export type BrowserFilterList = { code: string; messages: BrowserMessage[] }

export async function saveBetHeroBrowserLists(lists: BrowserFilterList[]) {
  return saveBetHeroFilterLists(lists.map((list) => ({ code: list.code, messages: list.messages.map(decodeBrowserMessage) })))
}

export async function saveBetHeroCatalog(entries: BetHeroCatalogEntry[]) {
  const unique = Array.from(new Map(entries.filter((entry) => entry.name.trim()).map((entry) => [`${entry.country ?? ''}:${entry.category ?? ''}:${entry.name.trim()}`, { ...entry, name: entry.name.trim() }])).values())
  await db.insert(sourceSnapshots).values({ source: BETHERO_CATALOG_SOURCE, payload: JSON.stringify(unique), summary: `${unique.length} bookmaker entries`, rowCount: unique.length }).onConflictDoUpdate({ target: sourceSnapshots.source, set: { payload: JSON.stringify(unique), summary: `${unique.length} bookmaker entries`, rowCount: unique.length, updatedAt: sql`now()` } })
  return unique.length
}

export async function getBetHeroCatalog(): Promise<BetHeroCatalogEntry[]> {
  const [snapshot] = await db.select({ payload: sourceSnapshots.payload }).from(sourceSnapshots).where(eq(sourceSnapshots.source, BETHERO_CATALOG_SOURCE)).limit(1)
  if (!snapshot?.payload) return []
  try { return JSON.parse(snapshot.payload) as BetHeroCatalogEntry[] } catch { return [] }
}

type StoredRow = {
  _id?: string
  parent_id?: string
  event?: string
  books_1?: unknown
  market_1?: string
  bet_name_1?: string
  profit?: number
}

export type FilterList = { code: string; messages: unknown[] }

const FILTER_SOURCE_PREFIX = 'bethero-filter:'
const filterSource = (code: string) => `${FILTER_SOURCE_PREFIX}${code}`
const configuredCodes = () => Object.keys(getCountryFilters()).map((code) => code.toLowerCase())

const rowKey = (row: StoredRow) => row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`

function applyMessage(state: Map<string, StoredRow>, message: unknown) {
  if (Array.isArray(message)) {
    for (const item of message) {
      if (Array.isArray(item)) applyMessage(state, item)
      else if (item && typeof item === 'object') {
        const row = item as StoredRow
        if (typeof row.event === 'string' && row.books_1) state.set(rowKey(row), row)
      }
    }
  } else if (message && typeof message === 'object') {
    const gone = (message as { gone?: unknown }).gone
    if (Array.isArray(gone)) for (const id of gone) if (typeof id === 'string') state.delete(id)
  }
}

async function upsertSnapshot(source: string, payload: string, summary: string, rowCount: number) {
  const values = { payload, summary, rowCount, updatedAt: new Date() }
  await db.insert(sourceSnapshots).values({ source, ...values }).onConflictDoUpdate({ target: sourceSnapshots.source, set: values })
}

// Each filter's list fully replaces what we had for that filter, so we show exactly what Bet Hero shows now.
// A filter that returned nothing this round (connection failed) keeps its previous list until the next round.
export async function saveBetHeroFilterLists(lists: FilterList[]) {
  const known = new Set(configuredCodes())
  const saved: string[] = []
  for (const list of lists) {
    const code = list.code.toLowerCase()
    if (!known.has(code) || list.messages.length === 0) continue
    const state = new Map<string, StoredRow>()
    for (const message of list.messages) applyMessage(state, message)
    const rows = [...state.values()]
    await upsertSnapshot(filterSource(code), JSON.stringify(rows, jsonSafe), `${code.toUpperCase()}: ${rows.length} rækker`, rows.length)
    saved.push(`${code.toUpperCase()} ${rows.length}`)
  }
  const rows = await readFilterRows()
  const summary = `Bet Hero: ${rows.length} rækker i alt (opdateret: ${saved.join(', ') || 'ingen'})`
  await upsertSnapshot(BETHERO_SNAPSHOT_SOURCE, '[]', summary, rows.length)
  return { rowCount: rows.length, summary }
}

async function readFilterRows() {
  const codes = configuredCodes()
  if (codes.length === 0) return []
  const snapshots = await db.select({ payload: sourceSnapshots.payload }).from(sourceSnapshots).where(inArray(sourceSnapshots.source, codes.map(filterSource)))
  const merged = new Map<string, StoredRow>()
  for (const snapshot of snapshots) {
    try {
      for (const row of JSON.parse(snapshot.payload) as StoredRow[]) merged.set(rowKey(row), row)
    } catch {}
  }
  return [...merged.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))
}

export async function getBetHeroSnapshotAgeMs() {
  const [row] = await db.select({ updatedAt: sourceSnapshots.updatedAt }).from(sourceSnapshots).where(eq(sourceSnapshots.source, BETHERO_SNAPSHOT_SOURCE)).limit(1)
  return row ? Date.now() - row.updatedAt.getTime() : Number.POSITIVE_INFINITY
}

export async function getBetHeroMessages(): Promise<unknown[]> {
  return [await readFilterRows()]
}

export async function getBetHeroSnapshot() {
  const [row] = await db.select().from(sourceSnapshots).where(eq(sourceSnapshots.source, BETHERO_SNAPSHOT_SOURCE)).limit(1)
  if (!row) return null
  const messages = await getBetHeroMessages()
  return { updatedAt: row.updatedAt, summary: row.summary, rowCount: row.rowCount, sample: JSON.stringify(firstRows(messages), jsonSafe, 1).slice(0, 2500) }
}

export function buildConsoleSnippet(bridgeUrl: string) {
  return `(() => {
  const BRIDGE = ${JSON.stringify(bridgeUrl)};
  const BRIDGE_ORIGIN = new URL(BRIDGE).origin;
  const TOKEN = ${JSON.stringify(ingestToken())};
  const MAX_MESSAGES = 60;
  const toB64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(text);
  };
  let pending = null;
  const send = () => {
    const popup = window.__betTrackerPopup;
    if (!pending || !popup || popup.closed) return;
    popup.postMessage({ type: 'bettracker', token: TOKEN, messages: pending }, BRIDGE_ORIGIN);
    pending = null;
  };
  const openBridge = () => {
    window.__betTrackerPopup = window.open(BRIDGE, 'bettracker-bridge', 'width=460,height=360');
    if (!window.__betTrackerPopup) console.log('BetTracker: Chrome blokerede vinduet. Tillad pop-ups for betherosports.com og kør koden igen.');
  };
  const deliver = (messages) => {
    pending = messages;
    const popup = window.__betTrackerPopup;
    if (popup && !popup.closed) send();
    else openBridge();
  };
  if (window.__betTrackerListener) window.removeEventListener('message', window.__betTrackerListener);
  window.__betTrackerListener = (event) => {
    if (event.origin !== BRIDGE_ORIGIN || !event.data) return;
    if (event.data.type === 'bettracker-ready') send();
    if (event.data.type === 'bettracker-result') console.log('BetTracker:', event.data.text);
  };
  window.addEventListener('message', window.__betTrackerListener);
  if (window.__betTrackerNative) window.WebSocket = window.__betTrackerNative;
  else window.__betTrackerNative = window.WebSocket;
  const Native = window.__betTrackerNative;
  if (window.__betTrackerStop) window.__betTrackerStop();
  clearInterval(window.__betTrackerTimer);
  const nativeSend = window.__betTrackerSend || Native.prototype.send;
  window.__betTrackerSend = nativeSend;
  const seen = new WeakSet();
  let buffer = [];
  let flushTimer = null;
  let lastFlush = 0;
  const flush = () => {
    flushTimer = null;
    lastFlush = Date.now();
    const parts = buffer;
    buffer = [];
    Promise.all(parts).then((messages) => {
      console.log('BetTracker:', messages.length, 'beskeder hentet fra Bet Hero');
      if (messages.length) deliver(messages);
    });
  };
  let current = null;
  const attach = (socket) => {
    if (seen.has(socket)) return;
    seen.add(socket);
    current = socket;
    buffer = [];
    console.log('BetTracker: fandt Bet Hero-forbindelsen, samler data');
    socket.addEventListener('message', (event) => {
      if (socket !== current) return;
      buffer.push(Promise.resolve(event.data instanceof Blob ? event.data.arrayBuffer() : event.data).then((data) => (typeof data === 'string' ? { text: data } : { b64: toB64(data) })));
      if (buffer.length > MAX_MESSAGES) buffer.shift();
      if (!flushTimer) flushTimer = setTimeout(flush, Math.max(4000, 60000 - (Date.now() - lastFlush)));
    });
  };
  Native.prototype.send = function (...args) {
    if (String(this.url).includes('surebets')) attach(this);
    return nativeSend.apply(this, args);
  };
  window.__betTrackerStop = () => {
    Native.prototype.send = nativeSend;
    clearTimeout(flushTimer);
  };
  openBridge();
  const findTab = (label) => Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim().toLowerCase() === label);
  const refresh = () => {
    const live = findTab('live');
    const prematch = findTab('prematch');
    if (!live || !prematch) {
      console.log('BetTracker: fandt ikke Prematch/Live-knapperne. Skift selv et filter på siden.');
      return;
    }
    live.click();
    setTimeout(() => prematch.click(), 2500);
  };
  setTimeout(refresh, 1500);
  console.log('BetTracker: klar. Koden skifter selv kort til Live og tilbage til Prematch for at fange data. Stop med window.__betTrackerStop()');
})();`
}
