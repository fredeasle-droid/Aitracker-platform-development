/** Surebets shown on the Surebets page (after rows for the same market are grouped). */
export const MAX_OPPORTUNITIES = 50
export const MAX_COUNTRY_OPPORTUNITIES = 5000
/** Markets (surebets) kept in the database; a market holds several bookmaker-pair rows. */
export const MAX_STORED_MARKETS = 5000
/** Bookmaker pairs kept per market, chosen so every bookmaker offering a pick is represented. */
export const MAX_PAIRS_PER_MARKET = 200
/** Margins above this are almost always feed errors (stale or mismatched odds) and are hidden. */
export const MAX_REALISTIC_PROFIT_PCT = 20
/** Bookmakers list slightly different start times for the same match; treat kickoffs this close as one event. */
export const KICKOFF_TOLERANCE_MS = 2 * 60 * 60 * 1000
