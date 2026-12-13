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
  {
    code: 'fi',
    name: 'Finland',
    ids: ['luckycasino', 'casumo', 'paf', 'unibet', 'veikkaus'],
  },
  {
    code: 'se',
    name: 'Sverige',
    ids: [
      'betmgm',
      'expekt',
      'gogocasino',
      'leovegas',
      '1x2',
      'atg',
      'flaxcasino',
      'goldenbull',
      'happycasino',
      'luckycasino',
      'paf',
      'speedybet',
      'svenskaspel',
      'unibet',
      'verajohn',
      'x3000',
      'bet365',
      'betfair',
      'betway',
      'sbk',
      'smarkets',
      'williamhill',
    ],
  },
]
