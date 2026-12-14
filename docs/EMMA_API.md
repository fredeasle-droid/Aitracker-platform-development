# Emma API

Read-only API that gives Emma surebets, stake splits, profit and coupon images. It is built from the scanner's stored feed. The scanner, browser script and database are not touched, and Emma never gets database access.

## Setup

1. In the Vercel project add the environment variable `EMMA_API_KEY` (a long random value, for example `openssl rand -base64 32`).
2. Optional variables:
   - `EMMA_ENABLED_COUNTRIES` - comma separated country codes Emma may publish in. Default `dk` (Danish Telegram group only).
   - `EMMA_AUTO_PUBLISH` - `true` enables automatic publishing. Default off; turn it on only once admin access works.
   - `EMMA_STAKES_JSON` - default stake overrides, for example `{"dk":1500,"se":2500}`.
3. Redeploy. On Emma's server store the key and base URL as secrets.

Every request needs `Authorization: Bearer <EMMA_API_KEY>` (or `x-api-key`). Without a configured key the API answers 503, with a wrong key 401.

## GET /api/emma/config

Returns defaults (`minProfitPct` 15, review threshold 30 %, max odds age 300 s, 3 posts per country per day at 09, 14 and 19 local time), `autoPublish`, and per country: currency, default stake, rounding step, locale, time zone and `channelEnabled`.

## GET /api/emma/surebets

| Parameter | Meaning |
| --- | --- |
| `country` | Required. `dk gb se no de es br pt fr it pl fi nl tr cz gr hu hr sk mx ar ch at be` |
| `minProfit` | Minimum profit after stake rounding, default 15 |
| `maxProfit` | Optional upper limit; there is no fixed maximum |
| `stake` | Total stake in the country's currency, default from the table below |
| `maxAge` | Max age of the odds in seconds, default 300 |
| `sport` | Optional sport filter |
| `exclude` | Comma separated ids already posted in the channel (no repeated posts) |
| `limit` | 1-100, default 20 |
| `includeRejected` | `true` also returns surebets that failed a check |
| `id` | Re-check a single surebet right before publishing. 404 means it is gone: do not publish |

Each item contains event, league, sport, market, kickoff (UTC and local), both legs (pick, odds, stake, return, bookmaker, link, alternative bookmakers), `totalStake`, `guaranteedReturn`, `profit`, `profitPct`, `currency`, `oddsAgeSec`, `oddsHash`, `status` and `checks`.

- Stakes are split so both outcomes pay out about the same, rounded to a sensible step per currency, and profit and percentage are recomputed from the rounded stakes.
- `status`: `ok` (publishable), `review` (profit above 30 %, must be validated by a person), `rejected` (a check failed).
- `id` is stable for the same bet. Before publishing, call again with `id` and compare `oddsHash`; if it changed, the odds moved.

Checks: both legs have a local bookmaker, different non-empty outcomes, known market, different bookmakers, implied probabilities below 100 %, profit positive after rounding, odds fresh, event not started, and recomputed profit within 3 points of the scanner's.

Limitation: the scanner delivers two-way pairs. Full outcome coverage and compatible settlement rules (for example void or push on handicaps and totals) cannot be proven from this data alone, so those markets should still be glanced at before the first live runs. Odds are re-checked against the latest scanner feed, not directly at the bookmakers.

## GET /api/emma/image

`?country=dk&id=<id>&stake=<optional>` returns a 1080x1350 PNG coupon with BetTrackerAI branding, the legs, stakes, guaranteed return and profit.

## Default stakes (each can be changed)

| Country | Stake | Currency |
| --- | --- | --- |
| Danmark | 1.000 | DKK |
| Storbritannien | 200 | GBP |
| Sverige | 2.000 | SEK |
| Norge | 2.000 | NOK |
| Brasilien | 1.000 | BRL |
| Polen | 600 | PLN |
| Tyrkiet | 5.000 | TRY |
| Tjekkiet | 3.500 | CZK |
| Ungarn | 50.000 | HUF |
| Mexico | 2.500 | MXN |
| Argentina | 200.000 | ARS |
| Schweiz | 200 | CHF |
| Tyskland, Spanien, Portugal, Frankrig, Italien, Finland, Holland, Graekenland, Kroatien, Slovakiet, Oestrig, Belgien | 200 | EUR |

## What stays on Emma's server

The API does not post or schedule anything. Emma decides the 09:00, 14:00 and 19:00 local slots (time zone from `/api/emma/config`), keeps the list of posted ids per channel and passes it as `exclude`, writes the text in the local language, and publishes.
