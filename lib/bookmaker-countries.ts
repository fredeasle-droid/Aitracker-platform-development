import { LOCAL_IDS } from '@/lib/local-bookmakers'

/**
 * Which bookmakers belong under each country in the bookmaker filter. A bookmaker can be in several countries.
 * Ids are the keys from bookmakerKey(); "ODDSET" is stored as danskespil because the scans treat them as one.
 */
export const BOOKMAKER_COUNTRY_SETS: { code: string; name: string; ids: string[] }[] = [
  { code: 'dk', name: 'Danmark', ids: [...LOCAL_IDS] },
  {
    code: 'de',
    name: 'Tyskland',
    ids: ['bwin', 'danskespil', 'winamax', 'bet365', 'betano', 'betway', 'merkurbets', 'tipico'],
  },
]
