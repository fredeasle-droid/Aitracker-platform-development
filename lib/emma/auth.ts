import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Returns an error response when the request lacks a valid Emma key, otherwise null. Fails closed. */
export function requireEmmaKey(request: Request): NextResponse | null {
  const expected = process.env.EMMA_API_KEY
  if (!expected) return NextResponse.json({ error: 'emma_api_not_configured' }, { status: 503 })

  const header = request.headers.get('authorization')
  const provided = header?.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : request.headers.get('x-api-key')?.trim()
  if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } })
  }
  return null
}
