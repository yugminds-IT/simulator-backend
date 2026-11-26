import type { PrismaService } from '../prisma.service';
import { norm } from '../yugminds/roster';

type Placed = { id: number; schoolId: string | null; grade: string | null; section: string | null };

/**
 * Books given to a whole section reach students placed there later: each one gets a BookAssignment row
 * the next time they sign in or a teacher/admin opens their roster. A row taken back from one student (off) is left alone.
 */
export async function applySectionBooks(db: PrismaService, students: Placed[]) {
  const schools = [...new Set(students.map((s) => s.schoolId).filter((x): x is string => !!x))];
  if (!schools.length) return;
  const grants = await db.sectionBook.findMany({ where: { schoolId: { in: schools } } });
  const data = students.flatMap((s) => grants
    .filter((g) => g.schoolId === s.schoolId && g.grade === norm(s.grade) && g.section === norm(s.section))
    .map((g) => ({ studentId: s.id, book: g.book, assignedBy: g.assignedBy })));
  if (data.length) await db.bookAssignment.createMany({ data, skipDuplicates: true });
}
