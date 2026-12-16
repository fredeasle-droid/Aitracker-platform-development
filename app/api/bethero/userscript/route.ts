import { ingestToken } from '@/lib/bethero-ingest'
import { COUNTRY_ROWS, getCountryFilters } from '@/lib/scrapers/bethero'

export const dynamic = 'force-dynamic'

function resolveOrigin(request: Request) {
  const url = new URL(request.url)
  const forced = url.searchParams.get('origin')
  if (forced) {
    try {
      const parsed = new URL(forced)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.origin
    } catch {}
  }
  // The preview proxy makes request.url read localhost:3000; the page the user clicked from knows the real host.
  const referer = request.headers.get('referer')
  if (referer) {
    try {
      return new URL(referer).origin
    } catch {}
  }
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const proto = request.headers.get('x-forwarded-proto') ?? 'https'
  if (host && !host.startsWith('localhost')) return `${proto}://${host}`
  return url.origin
}

export function GET(request: Request) {
  const origin = resolveOrigin(request)
  const bridge = `${origin}/bethero-bro`
  const token = ingestToken()
  const filters = Object.entries(getCountryFilters()).map(([code, id]) => ({ code: code.toUpperCase(), id }))
  const script = `// ==UserScript==
// @name         BetTracker Bet Hero bridge
// @version      3.${filters.length}
// @updateURL    ${origin}/api/bethero/userscript
// @downloadURL  ${origin}/api/bethero/userscript
// @match        https://betherosports.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
(() => {
  const BRIDGE = ${JSON.stringify(bridge)};
  const TOKEN = ${JSON.stringify(token)};
  const FILTERS = ${JSON.stringify(filters)};
  const EXTRA_ROWS = ${COUNTRY_ROWS};
  const EXTRA_LISTEN_MS = 12000;
  const MAX = 300;
  const encoder = new TextEncoder();
  let popup = null;
  let pending = [];
  let pendingCatalog = [];
  let flushTimer = null;
  let template = null;
  let extraStarted = false;
  let lastSocket = null;
  const scanCatalog = () => {
    const found = new Map();
    document.querySelectorAll('[data-bookmaker], [data-bookmaker-name], [role="option"]').forEach((node) => {
      const element = node;
      const name = element.getAttribute('data-bookmaker') || element.getAttribute('data-bookmaker-name') || element.textContent?.trim();
      if (!name || name.length < 2 || name.length > 80) return;
      const owner = element.closest('[data-country], [data-category], [role="dialog"]') || element;
      const country = owner.getAttribute?.('data-country') || undefined;
      const category = owner.getAttribute?.('data-category') || undefined;
      found.set(country + '|' + category + '|' + name, { name, country, category });
    });
    pendingCatalog = [...found.values()];
  };
  const toB64 = (buffer) => { const bytes = new Uint8Array(buffer); let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text); };
  const open = () => { if (!popup || popup.closed) popup = window.open(BRIDGE, 'bettracker-bridge', 'width=460,height=360'); };
  const status = (text, ok) => { open(); if (popup && !popup.closed) popup.postMessage({ type: 'bettracker-status', text, ok }, new URL(BRIDGE).origin); };
  const send = () => {
    scanCatalog();
    if (!pending.length && !pendingCatalog.length) return;
    open();
    if (popup && !popup.closed) {
      popup.postMessage({ type: 'bettracker', token: TOKEN, messages: pending.splice(0, MAX), catalog: pendingCatalog.splice(0) }, new URL(BRIDGE).origin);
      if (pending.length) scheduleSend();
    }
  };
  const scheduleSend = () => { clearTimeout(flushTimer); flushTimer = setTimeout(send, 5000); };
  const collect = (raw, country) => { Promise.resolve(raw instanceof Blob ? raw.arrayBuffer() : raw).then(data => pending.push({ ...(typeof data === 'string' ? { text: data } : { b64: toB64(data) }), ...(country ? { country } : {}) })).then(scheduleSend); };
  const concat = (parts) => { const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let offset = 0; for (const part of parts) { out.set(part, offset); offset += part.length; } return out; };
  const findBytes = (haystack, needle) => { outer: for (let i = 0; i <= haystack.length - needle.length; i++) { for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer; return i; } return -1; };
  const FILTERS_KEY = [0xa7, ...encoder.encode('filters')];
  const ROWS_KEY = [0xa4, ...encoder.encode('rows')];
  const patchFilter = (bytes, id) => {
    const at = findBytes(bytes, FILTERS_KEY);
    if (at < 0) return null;
    const start = at + FILTERS_KEY.length;
    const head = bytes[start];
    if (head < 0x90 || head > 0x9f) return null;
    let end = start + 1;
    for (let count = head & 0x0f; count > 0; count--) {
      const type = bytes[end];
      if (type >= 0xa0 && type <= 0xbf) end += 1 + (type & 0x1f);
      else if (type === 0xd9) end += 2 + bytes[end + 1];
      else return null;
    }
    const idBytes = encoder.encode(id);
    if (idBytes.length > 31) return null;
    return concat([bytes.subarray(0, start), Uint8Array.of(0x91, 0xa0 | idBytes.length), idBytes, bytes.subarray(end)]);
  };
  const patchRows = (bytes, rows) => {
    const at = findBytes(bytes, ROWS_KEY);
    if (at < 0) return bytes;
    const start = at + ROWS_KEY.length;
    const type = bytes[start];
    const length = type <= 0x7f ? 1 : type === 0xcc ? 2 : type === 0xcd ? 3 : type === 0xce ? 5 : 0;
    if (!length) return bytes;
    const encoded = rows <= 0x7f ? Uint8Array.of(rows) : rows <= 0xffff ? Uint8Array.of(0xcd, rows >> 8, rows & 0xff) : Uint8Array.of(0xce, (rows >>> 24) & 0xff, (rows >> 16) & 0xff, (rows >> 8) & 0xff, rows & 0xff);
    return concat([bytes.subarray(0, start), encoded, bytes.subarray(start + length)]);
  };
  const EXHAUSTIVE_KEY = [0xaa, ...encoder.encode('exhaustive')];
  const patchExhaustiveOff = (bytes) => {
    const at = findBytes(bytes, EXHAUSTIVE_KEY);
    if (at < 0) return bytes;
    const out = bytes.slice();
    if (out[at + EXHAUSTIVE_KEY.length] === 0xc3) out[at + EXHAUSTIVE_KEY.length] = 0xc2;
    return out;
  };
  const runExtra = (url, protocols) => {
    if (extraStarted || !template || !FILTERS.length) return;
    extraStarted = true;
    setTimeout(() => { extraStarted = false; }, 50000);
    const target = new URL(String(url));
    target.searchParams.set('rows', String(EXTRA_ROWS));
    FILTERS.forEach(({ code, id }) => {
      const message = patchFilter(patchExhaustiveOff(patchRows(template, EXTRA_ROWS)), id);
      if (!message) { console.warn('[BetTracker] kunne ikke bygge abonnement for filter', id); status(code + ' (' + id + '): kunne ikke bygge abonnement', false); return; }
      const socket = new Native(target.toString(), protocols);
      let received = 0;
      socket.addEventListener('open', () => socket.send(message));
      socket.addEventListener('message', (event) => { received++; collect(event.data, code.toLowerCase()); });
      socket.addEventListener('error', () => console.warn('[BetTracker] filter', id, 'fejlede'));
      setTimeout(() => { console.log('[BetTracker] filter', id, received, 'beskeder'); status(code + ' (' + id + '): ' + received + ' beskeder', received > 0); socket.close(); }, EXTRA_LISTEN_MS);
    });
  };
  const captureTemplate = (data, url, protocols) => {
    if (template) return;
    Promise.resolve(data instanceof Blob ? data.arrayBuffer() : data).then((raw) => {
      const bytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : ArrayBuffer.isView(raw) ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) : null;
      if (!bytes || findBytes(bytes, FILTERS_KEY) < 0) return;
      template = bytes.slice();
      lastSocket = { url, protocols };
      runExtra(url, protocols);
    });
  };
  setInterval(() => { if (template && lastSocket) runExtra(lastSocket.url, lastSocket.protocols); }, 60000);
  window.addEventListener('message', (event) => { if (event.origin === new URL(BRIDGE).origin && event.data?.type === 'bettracker-ready') send(); });
  const Native = window.WebSocket;
  window.WebSocket = class extends Native {
    constructor(url, protocols) {
      super(url, protocols);
      if (!String(url).includes('/ws/surebets')) return;
      const nativeSend = this.send.bind(this);
      this.send = (data) => { captureTemplate(data, url, protocols); return nativeSend(data); };
      this.addEventListener('message', (event) => collect(event.data));
    }
  };
  setInterval(() => { if (location.pathname.includes('/arbitrage')) location.reload(); }, 60000);
  setTimeout(open, 2500);
})();
`
  return new Response(script, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Content-Disposition': 'attachment; filename="bettracker-bethero.user.js"' } })
}
