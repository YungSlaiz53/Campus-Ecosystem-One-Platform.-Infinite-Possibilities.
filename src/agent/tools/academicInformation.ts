import { z } from 'zod';
import type { CampusStore } from '../../../server/store';

export const academicInfoInputSchema = z.object({
  universityId: z.string().max(80).optional().describe('Optional tenant/university identifier'),
  topic: z
    .enum(['overview', 'faculties', 'departments', 'courses', 'calendar'])
    .optional()
    .default('overview'),
  filter: z.string().max(100).optional().describe('Optional keyword filter for faculties, departments, or courses'),
});

export type AcademicInfoInput = z.infer<typeof academicInfoInputSchema>;

export function runAcademicInformationTool(store: CampusStore, input: AcademicInfoInput) {
  const data = store.getData();
  const uniId = input.universityId?.trim() || data.universities[0]?.id || 'univ-abu-zaria';
  const uni = data.universities.find((u) => u.id === uniId);

  if (!uni) {
    return {
      found: false,
      error: `University "${uniId}" was not found in the local registry.`,
    };
  }

  const q = input.filter?.trim().toLowerCase() || '';
  const filterList = (items: string[]) => (q ? items.filter((i) => i.toLowerCase().includes(q)) : items);

  const faculties = filterList(uni.faculties);
  const departments = filterList(uni.departments);
  const courses = filterList(uni.courses);

  return {
    found: true,
    universityId: uni.id,
    name: uni.name,
    abbreviation: uni.abbreviation,
    city: uni.city,
    country: uni.country,
    academicCalendarSummary: uni.academicCalendarSummary || 'No calendar summary configured.',
    faculties: input.topic === 'overview' || input.topic === 'faculties' ? faculties : undefined,
    departments: input.topic === 'overview' || input.topic === 'departments' ? departments : undefined,
    courses: input.topic === 'overview' || input.topic === 'courses' ? courses : undefined,
    officialNoticesCount: data.announcements.filter((a) => a.universityId === uni.id && a.isOfficial).length,
    upcomingEvents: data.events
      .filter((e) => e.universityId === uni.id)
      .slice(0, 5)
      .map((e) => ({ title: e.title, category: e.category, location: e.location, startAt: e.startAt })),
  };
}
