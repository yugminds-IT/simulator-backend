// Who may open which book. Pure rules: callers load the grants, placements and overrides.
import { norm } from './yugminds/roster';

/** An admin push (AccessGrant row). grade/section are normalised; '' = every grade / every section in the grade. */
export type Grant = { schoolId: string; grade: string; section: string; book: string };
/** Where a student sits, or one section a teacher teaches. */
export type Place = { schoolId: string; grade: string | null; section: string | null };
/** BookAssignment row: off = switched off for this student, else an extra book given to them alone. */
export type Override = { book: string; off: boolean };

export const covers = (g: Grant, p: Place) =>
  g.schoolId === p.schoolId && (!g.grade || g.grade === norm(p.grade)) && (!g.section || g.section === norm(p.section));

/** Books granted to anyone at one of these places (a student's placement, or a teacher's sections). */
export const granted = (grants: Grant[], places: Place[]) =>
  new Set(grants.filter((g) => places.some((p) => covers(g, p))).map((g) => g.book));

/** Every book granted anywhere in these schools (school admins). */
export const schoolBooks = (grants: Grant[], schoolIds: string[]) =>
  new Set(grants.filter((g) => schoolIds.includes(g.schoolId)).map((g) => g.book));

export function studentBooks(grants: Grant[], places: Place[], overrides: Override[]) {
  const books = granted(grants, places);
  for (const o of overrides) if (o.off) books.delete(o.book); else books.add(o.book);
  return books;
}
