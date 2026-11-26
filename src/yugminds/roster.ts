// Pure roster rules, mirrored from Yugminds teacher-extra.controller.ts (teacherStudentIds).

export type RosterStudent = { id: number; name: string; email: string; schoolId: string; school: string; grade: string | null; section: string | null };
export type TeacherSection = { schoolId: string; grade: string; section: string };

/** "Grade 5" = "5", "Section A" = "A", case and spaces ignored. */
export const norm = (v?: string | null) =>
  String(v ?? '').toLowerCase().replace(/\b(grade|section|class)\b/g, '').replace(/\s+/g, '').trim();

/** Students sitting in one of the teacher's sections (same school, grade and section). */
export function inTeacherSections(sections: TeacherSection[], students: RosterStudent[]) {
  const keys = new Set(sections.map((s) => `${s.schoolId}:${norm(s.grade)}:${norm(s.section)}`));
  return students.filter((s) => keys.has(`${s.schoolId}:${norm(s.grade)}:${norm(s.section)}`));
}
