// Origin names: countries and the catalogue's regions (Cajun, Caribbean,
// Mediterranean) take the reader's language; the stored value never changes.
import {
  ORIGINS,
  flagForOriginName,
  localizedCountryName,
  countryByName,
  searchOrigins,
} from '../../modules/countries';

describe('localizedCountryName', () => {
  it('translates a country', () => {
    expect(localizedCountryName('Germany', 'fr')).toBe('Allemagne');
    expect(localizedCountryName('Germany', 'en')).toBe('Germany');
  });

  it('translates the regions of the catalogue', () => {
    expect(localizedCountryName('Caribbean', 'fr')).toBe('Caraïbes');
    expect(localizedCountryName('Mediterranean', 'fr')).toBe('Méditerranée');
    expect(localizedCountryName('Cajun', 'fr')).toBe('Cajun');
    expect(localizedCountryName('Mediterranean', 'en')).toBe('Mediterranean');
  });

  it('matches the stored value whatever its case', () => {
    expect(localizedCountryName('mediterranean', 'fr')).toBe('Méditerranée');
  });

  it('keeps an unknown origin as stored', () => {
    expect(localizedCountryName('Atlantis', 'fr')).toBe('Atlantis');
    expect(localizedCountryName(undefined, 'fr')).toBeUndefined();
  });
});

describe('searchOrigins', () => {
  const names = (query) => searchOrigins(ORIGINS, query).map((o) => o.nameFr);

  it('ignores accents in the query and in the names', () => {
    expect(names('equateur')).toEqual(['Équateur']);
    expect(names('medit')).toEqual(['Méditerranée']);
    expect(names('MÉDIT')).toEqual(['Méditerranée']);
    expect(names('caraibes')).toEqual(['Caraïbes']);
  });

  it('finds a French or an English name', () => {
    expect(names('allemagne')).toEqual(['Allemagne']);
    expect(names('germany')).toEqual(['Allemagne']);
  });

  it('keeps every origin for an empty query', () => {
    expect(searchOrigins(ORIGINS, '  ')).toBe(ORIGINS);
    expect(searchOrigins(ORIGINS, '')).toBe(ORIGINS);
  });
});

describe('regions', () => {
  it('have a globe and no country', () => {
    expect(flagForOriginName('Mediterranean')).toBe('🌍');
    expect(countryByName('Mediterranean')).toBeNull();
  });

  it('can be picked, under their stored English value', () => {
    const names = ORIGINS.map((o) => o.name);
    expect(names).toEqual(expect.arrayContaining(['Cajun', 'Caribbean', 'Mediterranean']));
    expect(new Set(names).size).toBe(names.length);
  });
});
