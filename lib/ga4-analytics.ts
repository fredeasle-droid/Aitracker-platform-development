import 'server-only'
import { createSign } from 'node:crypto'

const PROPERTY_ID = '566350279'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'

let tokenCache: { accessToken: string; expiresAt: number } | undefined

type GoogleTokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string }
type ReportResponse = {
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[]
  error?: { message?: string; status?: string }
}
type ReportRow = NonNullable<ReportResponse['rows']>[number]

function getCredentials() {
  const email = process.env.GSC_CLIENT_EMAIL?.trim()
  const privateKey = process.env.GSC_PRIVATE_KEY?.replace(/\\n/g, '\n').trim()
  if (!email || !privateKey) throw new Error('Google Analytics-adgangen er ikke konfigureret på serveren.')
  return { email, privateKey }
}

async function getAccessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.accessToken

  const { email, privateKey } = getCredentials()
  const now = Math.floor(Date.now() / 1000)
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey).toString('base64url')
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as GoogleTokenResponse
  if (!response.ok || !data.access_token) {
    throw new Error(`Google-login fejlede: ${data.error_description ?? data.error ?? response.status}`)
  }
  tokenCache = { accessToken: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 }
  return data.access_token
}

async function queryAnalytics(endpoint: 'runReport' | 'runRealtimeReport', body: object, token: string) {
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY_ID}:${endpoint}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as ReportResponse
  if (!response.ok) throw new Error(`GA4 svarede ${response.status}: ${data.error?.message ?? 'ukendt fejl'}`)
  return data
}

function metricValue(row: ReportRow, index: number) {
  const raw = row.metricValues?.[index]?.value
  const value = raw ? Number(raw) : 0
  return Number.isFinite(value) ? value : 0
}

export async function getGa4DashboardData() {
  const { email } = getCredentials()
  const token = await getAccessToken()
  const [realtime, minuteActivity, daily] = await Promise.all([
    queryAnalytics('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] }, token),
    queryAnalytics('runRealtimeReport', {
      dimensions: [{ name: 'minutesAgo' }],
      metrics: [{ name: 'activeUsers' }],
      orderBys: [{ dimension: { dimensionName: 'minutesAgo', desc: true } }],
      limit: '30',
    }, token),
    queryAnalytics('runReport', {
      dateRanges: [{ startDate: '6daysAgo', endDate: 'today' }],
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }],
      orderBys: [{ dimension: { dimensionName: 'date' } }],
      limit: '7',
    }, token),
  ])

  const activeUsers = Number(realtime.rows?.[0]?.metricValues?.[0]?.value ?? 0)
  const series = (daily.rows ?? []).map((row) => {
    const date = row.dimensionValues?.[0]?.value ?? ''
    return {
      date,
      label: date.length === 8 ? `${date.slice(6, 8)}.${date.slice(4, 6)}` : date,
      activeUsers: metricValue(row, 0),
      sessions: metricValue(row, 1),
      pageViews: metricValue(row, 2),
    }
  })
  const minuteSeries = Array.from({ length: 30 }, (_, index) => {
    const minute = 29 - index
    const row = minuteActivity.rows?.find((item) => Number(item.dimensionValues?.[0]?.value) === minute)
    return { minute, label: `${minute} min`, activeUsers: row ? metricValue(row, 0) : 0 }
  })
  const todayParts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const todayKey = `${todayParts.find((part) => part.type === 'year')?.value}${todayParts.find((part) => part.type === 'month')?.value}${todayParts.find((part) => part.type === 'day')?.value}`
  const today = series.find((row) => row.date === todayKey)

  return {
    activeUsers,
    today: { activeUsers: today?.activeUsers ?? 0, sessions: today?.sessions ?? 0, pageViews: today?.pageViews ?? 0 },
    series,
    minuteSeries,
    updatedAt: new Date().toISOString(),
    serviceAccountEmail: email,
  }
}
