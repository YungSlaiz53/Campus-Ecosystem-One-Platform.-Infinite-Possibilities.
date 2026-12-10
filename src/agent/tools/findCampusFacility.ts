import { z } from 'zod';
import type { CampusStore } from '../../../server/store';

export const findFacilityInputSchema = z.object({
  query: z.string().min(1).max(160).describe('Facility, hostel, library, lecture theater, or department name'),
  universityId: z.string().max(80).optional().describe('Optional tenant/university identifier'),
  category: z
    .enum(['All', 'Lecture', 'Hostel', 'Food', 'Admin', 'Recreation', 'Library', 'Department', 'Laboratory', 'Clinic', 'Gate'])
    .optional()
    .default('All'),
});

export type FindFacilityInput = z.infer<typeof findFacilityInputSchema>;

export function runFindCampusFacilityTool(store: CampusStore, input: FindFacilityInput) {
  const data = store.getData();
  const uniId = input.universityId?.trim() || data.universities[0]?.id || 'univ-abu-zaria';
  const q = input.query.trim().toLowerCase();

  const matches = data.campusLocations
    .filter((loc) => loc.universityId === uniId)
    .filter((loc) => input.category === 'All' || loc.category === input.category)
    .filter((loc) => {
      const hay = `${loc.name} ${loc.code} ${loc.category} ${loc.description} ${loc.departments.join(' ')} ${loc.facilities.join(' ')}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 8)
    .map((loc) => ({
      id: loc.id,
      name: loc.name,
      code: loc.code,
      category: loc.category,
      openingHours: loc.openingHours,
      description: loc.description,
      coordinates: { latitude: loc.latitude, longitude: loc.longitude },
      coordinateAccuracy: loc.coordinateAccuracy || (loc.verifiedAt ? 'verified-coordinates' : 'campus-centroid'),
      departments: loc.departments,
      facilities: loc.facilities,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`,
    }));

  return {
    universityId: uniId,
    query: input.query,
    count: matches.length,
    facilities: matches,
  };
}
