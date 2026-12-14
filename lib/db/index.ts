import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

// Preview deployments share the production database, so they read and write their own copy of
// `opportunities` in the `preview` schema. The pooled URL rejects startup options, so previews use
// the direct connection, which also keeps the search_path from leaking into production sessions.
const isPreview = process.env.VERCEL_ENV === 'preview'

export const pool = new Pool(
  isPreview
    ? {
        connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
        options: '-c search_path=preview,public',
        max: 5,
      }
    : { connectionString: process.env.DATABASE_URL },
)
export const db = drizzle(pool, { schema })
