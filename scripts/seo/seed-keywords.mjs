// Seeds tracked Search Console keywords for the newer markets. Idempotent: existing rows are left untouched.
// Run: node --env-file-if-exists=/vercel/share/.env.project scripts/seo/seed-keywords.mjs
import pg from 'pg'

const PATHS = {
  S: '/surebets',
  C: '/beregn',
  A: '/guide/arbitrage-betting',
  W: '/guide/hvad-er-surebets',
  M: '/guide/matched-betting',
  V: '/guide/value-betting',
  D: '/guide/dutching-betting',
  H: '/guide/asiatisk-handicap',
  G: '/guide/bookmakerens-margin',
  L: '/guide/er-surebets-lovligt',
  X: '/guide/undgaa-begraensning',
  B: '/bonus',
  T: '/dagens-surebets',
  K: '/guide/bankroll-management',
  O: '/guide/odds-beregner',
  R: '/guide/bet-tracker',
  I: '/guide/roi-betting',
  Y: '/guide/skat-paa-spillegevinster',
  F: '/guide/find-surebets-automatisk',
  E: '/guide/live-arbitrage-betting-scanner',
  N: '/',
}

const KEYWORDS = {
  tr: [
    ['surebet', 'S'], ['surebets', 'S'], ['surebet hesaplayıcı', 'C'], ['arbitraj bahis', 'A'], ['spor bahislerinde arbitraj', 'A'],
    ['surebet nedir', 'W'], ['matched betting', 'M'], ['value bet nedir', 'V'], ['dutching bahis', 'D'], ['asya handikap', 'H'],
    ['bahis sitesi marjı', 'G'], ['surebet yasal mı', 'L'], ['bahis sitesi limit', 'X'], ['hoş geldin bonusu bahis', 'B'], ['bugünün surebetleri', 'T'],
    ['bahis kasa yönetimi', 'K'], ['oran hesaplama', 'O'], ['bahis takip', 'R'], ['bahis roi', 'I'], ['surebet bulma', 'F'], ['canlı surebet', 'E'], ['surebet tarayıcı', 'N'],
  ],
  cs: [
    ['surebet', 'S'], ['surebety', 'S'], ['surebet kalkulačka', 'C'], ['arbitráž sázení', 'A'], ['sportovní arbitráž', 'A'],
    ['co je surebet', 'W'], ['matched betting', 'M'], ['value bets', 'V'], ['dutching sázky', 'D'], ['asijský handicap', 'H'],
    ['marže sázkové kanceláře', 'G'], ['je surebet legální', 'L'], ['limity u sázkových kanceláří', 'X'], ['bonus za registraci sázky', 'B'], ['dnešní surebety', 'T'],
    ['správa bankrollu', 'K'], ['kalkulačka kurzů', 'O'], ['sledování sázek', 'R'], ['roi sázení', 'I'], ['jak najít surebety', 'F'], ['live surebety', 'E'], ['surebet skener', 'N'],
  ],
  el: [
    ['surebet', 'S'], ['surebets', 'S'], ['αριθμομηχανή surebet', 'C'], ['αρμπιτράζ στοιχήματος', 'A'], ['αρμπιτράζ αθλητικό στοίχημα', 'A'],
    ['τι είναι το surebet', 'W'], ['matched betting', 'M'], ['value bets', 'V'], ['dutching στοίχημα', 'D'], ['ασιατικό handicap', 'H'],
    ['περιθώριο στοιχηματικής', 'G'], ['είναι νόμιμο το arbitrage στοίχημα', 'L'], ['περιορισμοί λογαριασμού στοιχηματικής', 'X'], ['μπόνους καλωσορίσματος στοίχημα', 'B'], ['surebets σήμερα', 'T'],
    ['διαχείριση bankroll στοίχημα', 'K'], ['υπολογισμός αποδόσεων', 'O'], ['καταγραφή στοιχημάτων', 'R'], ['roi στοίχημα', 'I'], ['εύρεση surebets', 'F'], ['live surebets', 'E'], ['surebet scanner', 'N'],
  ],
  hu: [
    ['surebet', 'S'], ['surebetek', 'S'], ['surebet kalkulátor', 'C'], ['arbitrázs fogadás', 'A'], ['sportfogadás arbitrázs', 'A'],
    ['mi az a surebet', 'W'], ['matched betting', 'M'], ['value bet', 'V'], ['dutching fogadás', 'D'], ['ázsiai hendikep', 'H'],
    ['fogadóiroda árrés', 'G'], ['legális a surebet', 'L'], ['fogadóiroda limitálás', 'X'], ['üdvözlő bónusz fogadás', 'B'], ['mai surebetek', 'T'],
    ['bankroll kezelés fogadás', 'K'], ['szorzó kalkulátor', 'O'], ['fogadás nyilvántartó', 'R'], ['roi sportfogadás', 'I'], ['surebet keresés', 'F'], ['live surebet', 'E'], ['surebet szkenner', 'N'],
  ],
  hr: [
    ['surebet', 'S'], ['surebets', 'S'], ['surebet kalkulator', 'C'], ['arbitraža klađenje', 'A'], ['sportska arbitraža', 'A'],
    ['što je surebet', 'W'], ['matched betting', 'M'], ['value bet', 'V'], ['dutching klađenje', 'D'], ['azijski hendikep', 'H'],
    ['marža kladionice', 'G'], ['je li surebet legalan', 'L'], ['ograničenja računa u kladionici', 'X'], ['bonus dobrodošlice kladionica', 'B'], ['današnji surebets', 'T'],
    ['upravljanje bankrollom', 'K'], ['kalkulator koeficijenata', 'O'], ['praćenje oklada', 'R'], ['roi klađenje', 'I'], ['kako pronaći surebets', 'F'], ['live surebets', 'E'], ['surebet skener', 'N'],
  ],
  sk: [
    ['surebet', 'S'], ['surebety', 'S'], ['surebet kalkulačka', 'C'], ['arbitráž stávkovanie', 'A'], ['športová arbitráž', 'A'],
    ['čo je surebet', 'W'], ['matched betting', 'M'], ['value bets', 'V'], ['dutching stávky', 'D'], ['ázijský hendikep', 'H'],
    ['marža stávkovej kancelárie', 'G'], ['je surebet legálny', 'L'], ['limity v stávkových kanceláriách', 'X'], ['uvítací bonus stávky', 'B'], ['dnešné surebety', 'T'],
    ['správa bankrollu', 'K'], ['kalkulačka kurzov', 'O'], ['sledovanie stávok', 'R'], ['roi stávkovanie', 'I'], ['ako nájsť surebety', 'F'], ['live surebety', 'E'], ['surebet skener', 'N'],
  ],
  mx: [
    ['surebets', 'S'], ['surebet apuestas seguras', 'S'], ['calculadora surebet', 'C'], ['arbitraje en apuestas deportivas', 'A'], ['arbitraje apuestas méxico', 'A'],
    ['qué es una surebet', 'W'], ['matched betting méxico', 'M'], ['value bets apuestas', 'V'], ['dutching apuestas', 'D'], ['hándicap asiático explicado', 'H'],
    ['margen de la casa de apuestas', 'G'], ['es legal el arbitraje en apuestas en méxico', 'L'], ['límites en casas de apuestas', 'X'], ['bono de bienvenida apuestas méxico', 'B'], ['surebets de hoy', 'T'],
    ['gestión de bankroll apuestas', 'K'], ['calculadora de momios', 'O'], ['registro de apuestas', 'R'], ['roi apuestas deportivas', 'I'], ['encontrar surebets', 'F'], ['surebets en vivo', 'E'], ['escáner de surebets', 'N'],
  ],
  ar: [
    ['surebets', 'S'], ['surebet apuestas seguras', 'S'], ['calculadora surebet', 'C'], ['arbitraje en apuestas deportivas', 'A'], ['arbitraje apuestas argentina', 'A'],
    ['qué es una surebet', 'W'], ['matched betting argentina', 'M'], ['value bets apuestas', 'V'], ['dutching apuestas', 'D'], ['hándicap asiático explicado', 'H'],
    ['margen de la casa de apuestas', 'G'], ['es legal el arbitraje en apuestas en argentina', 'L'], ['límites en casas de apuestas', 'X'], ['bono de bienvenida apuestas argentina', 'B'], ['surebets de hoy', 'T'],
    ['gestión de bankroll apuestas', 'K'], ['calculadora de cuotas', 'O'], ['registro de apuestas', 'R'], ['roi apuestas deportivas', 'I'], ['encontrar surebets', 'F'], ['surebets en vivo', 'E'], ['escáner de surebets', 'N'],
  ],
  ch: [
    ['surebets', 'S'], ['surebet', 'S'], ['surebet rechner', 'C'], ['sportwetten arbitrage', 'A'], ['arbitrage wetten schweiz', 'A'],
    ['was sind surebets', 'W'], ['matched betting schweiz', 'M'], ['value bets', 'V'], ['dutching wetten', 'D'], ['asian handicap erklärt', 'H'],
    ['wettanbieter marge', 'G'], ['sind surebets legal schweiz', 'L'], ['limitierte wettkonten', 'X'], ['sportwetten bonus schweiz', 'B'], ['surebets heute', 'T'],
    ['bankroll management sportwetten', 'K'], ['quotenrechner', 'O'], ['wett tracker', 'R'], ['roi sportwetten', 'I'], ['surebets finden', 'F'], ['live surebets', 'E'], ['surebet scanner', 'N'],
  ],
  at: [
    ['surebets', 'S'], ['surebet', 'S'], ['surebet rechner', 'C'], ['sportwetten arbitrage', 'A'], ['arbitrage wetten österreich', 'A'],
    ['was sind surebets', 'W'], ['matched betting österreich', 'M'], ['value bets', 'V'], ['dutching wetten', 'D'], ['asian handicap erklärt', 'H'],
    ['wettanbieter marge', 'G'], ['sind surebets legal österreich', 'L'], ['limitierte wettkonten', 'X'], ['sportwetten bonus österreich', 'B'], ['surebets heute', 'T'],
    ['bankroll management sportwetten', 'K'], ['quotenrechner', 'O'], ['wett tracker', 'R'], ['roi sportwetten', 'I'], ['surebets finden', 'F'], ['live surebets', 'E'], ['surebet scanner', 'N'],
  ],
  be: [
    ['surebets', 'S'], ['surebet', 'S'], ['surebet calculator', 'C'], ['arbitrage wedden', 'A'], ['sportweddenschappen arbitrage belgië', 'A'],
    ['wat zijn surebets', 'W'], ['matched betting belgië', 'M'], ['value bets', 'V'], ['dutching wedden', 'D'], ['asian handicap uitleg', 'H'],
    ['bookmaker marge', 'G'], ['zijn surebets legaal in belgië', 'L'], ['beperkte bookmaker account', 'X'], ['welkomstbonus sportwedden belgië', 'B'], ['surebets vandaag', 'T'],
    ['bankroll management wedden', 'K'], ['odds calculator', 'O'], ['wedden bijhouden', 'R'], ['roi sportwedden', 'I'], ['surebets vinden', 'F'], ['live surebets', 'E'], ['surebet scanner', 'N'],
  ],
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
let inserted = 0
for (const [locale, rows] of Object.entries(KEYWORDS)) {
  for (const [keyword, key] of rows) {
    const res = await pool.query(
      'insert into seo_keywords (locale, keyword, target_path) values ($1, $2, $3) on conflict (locale, keyword) do nothing',
      [locale, keyword, PATHS[key]],
    )
    inserted += res.rowCount ?? 0
  }
}
const counts = await pool.query('select locale, count(*)::int n from seo_keywords group by 1 order by 1')
console.log(`Inserted ${inserted} keywords`)
console.log(counts.rows.map((r) => `${r.locale}:${r.n}`).join(' '))
await pool.end()
