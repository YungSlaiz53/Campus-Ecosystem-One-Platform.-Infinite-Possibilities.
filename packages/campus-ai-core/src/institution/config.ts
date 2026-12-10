import type { InstitutionConfig } from '../types.ts';

export const GENERIC_INSTITUTION_TEMPLATE: InstitutionConfig = {
  id: 'univ-template',
  name: 'Your University Name',
  abbreviation: 'UNI',
  country: 'Country',
  region: 'State / Region',
  city: 'City',
  address: 'Main University Campus',
  timezone: 'UTC',
  currency: 'USD',
  academicCalendarSummary: 'Configure your academic session dates in Admin Governance.',
  faculties: ['Faculty of Science', 'Faculty of Engineering', 'Faculty of Arts & Social Sciences'],
  departments: ['Computer Science', 'Electrical Engineering', 'Economics'],
  gradingScale: {
    maxCgpa: 5.0,
    passMinimumGpa: 1.0,
  },
  mapConfig: {
    centerLat: 0,
    centerLng: 0,
    defaultZoom: 15,
    campusBoundsLabel: 'Main Campus',
  },
};

export function createInstitutionConfig(
  overrides: Partial<InstitutionConfig> & Pick<InstitutionConfig, 'id' | 'name' | 'abbreviation'>
): InstitutionConfig {
  return {
    ...GENERIC_INSTITUTION_TEMPLATE,
    ...overrides,
    gradingScale: {
      ...GENERIC_INSTITUTION_TEMPLATE.gradingScale,
      ...(overrides.gradingScale || {}),
    },
    mapConfig: {
      ...GENERIC_INSTITUTION_TEMPLATE.mapConfig,
      ...(overrides.mapConfig || {}),
    },
    faculties: overrides.faculties ?? GENERIC_INSTITUTION_TEMPLATE.faculties,
    departments: overrides.departments ?? GENERIC_INSTITUTION_TEMPLATE.departments,
  };
}
