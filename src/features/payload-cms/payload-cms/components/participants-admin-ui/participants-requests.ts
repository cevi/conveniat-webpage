import type { CourseCollection } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import type { EnrolmentRefusal } from '@/features/payload-cms/payload-cms/endpoints/course-participants-manager';

/** Somebody who is enrolled, as the list shows them. */
export interface Participant {
  uuid: string;
  fullName: string;
  nickname: string;
  /** The names of their Höfe and Quartiere, or nothing. */
  hof: string;
  quartier: string;
}

/** The Schichteinsatz or Programmblock people are enrolled in. */
export interface Course {
  collection: CourseCollection;
  id: string;
}

export type DownloadFormat = 'pdf' | 'xlsx' | 'csv';

const courseUrl = ({ collection, id }: Course): string => `/api/${collection}/${id}`;

export const downloadUrl = (course: Course, format: DownloadFormat): string =>
  `${courseUrl(course)}/participants-export?format=${format}`;

/** @throws when the list cannot be read */
export const fetchParticipants = async (course: Course): Promise<Participant[]> => {
  const response = await fetch(`${courseUrl(course)}/participants-export?format=json`);
  if (!response.ok) throw new Error(`participants answered ${String(response.status)}`);
  return ((await response.json()) as { participants?: Participant[] }).participants ?? [];
};

/** Whether the admin panel leaves out Hof and Quartier, as long as they are not final. */
export const fetchHidesHof = async (): Promise<boolean> => {
  const response = await fetch('/api/globals/app-feature-flags');
  if (!response.ok) return false;
  return ((await response.json()) as { hideHofAndQuartier?: boolean }).hideHofAndQuartier ?? false;
};

/** Enrols one person; answers with why it was refused, or undefined when it worked. */
export const enrolPerson = async (
  course: Course,
  userId: string,
): Promise<{ reason: EnrolmentRefusal | 'failed'; conflict: string } | undefined> => {
  try {
    const response = await fetch(`${courseUrl(course)}/participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (response.ok) return undefined;
    const answer = (await response.json()) as { reason?: EnrolmentRefusal; conflict?: string };
    return { reason: answer.reason ?? 'failed', conflict: answer.conflict ?? '' };
  } catch {
    return { reason: 'failed', conflict: '' };
  }
};

/** Whether the person is no longer enrolled. */
export const unenrolPerson = async (course: Course, userId: string): Promise<boolean> => {
  try {
    const response = await fetch(`${courseUrl(course)}/participants?userId=${userId}`, {
      method: 'DELETE',
    });
    return response.ok;
  } catch {
    return false;
  }
};
