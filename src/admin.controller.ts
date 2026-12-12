import { Body, Controller, Get, NotFoundException, Param, Put, Req, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { studentBooks } from './access';
import { BOOK_IDS } from './books';
import { AdminOnly, AuthGuard } from './auth/auth.guard';
import { AuthService, type SimUser } from './auth/auth.service';
import { PrismaService } from './prisma.service';
import { inTeacherSections, norm, type RosterStudent } from './yugminds/roster';
import { YugmindsService } from './yugminds/yugminds.service';

/** Grades → sections of one school (from YugMinds Grade/Section, plus any grade/section students are placed in), with student counts.
 *  key = the normalised value a grant stores; name = as typed in YugMinds. */
function gradesOf(structure: { grade: string; section: string | null }[], students: RosterStudent[]) {
  const grades = new Map<string, { key: string; name: string; students: number; sections: Map<string, { key: string; name: string; students: number }> }>();
  const add = (g: string | null, sec: string | null) => {
    const gk = norm(g); if (!gk) return;
    const grade = grades.get(gk) ?? grades.set(gk, { key: gk, name: g!, students: 0, sections: new Map() }).get(gk)!;
    const sk = norm(sec); if (sk && !grade.sections.has(sk)) grade.sections.set(sk, { key: sk, name: sec!, students: 0 });
  };
  structure.forEach((r) => add(r.grade, r.section));
  for (const s of students) {
    add(s.grade, s.section);
    const g = grades.get(norm(s.grade)); if (!g) continue;
    g.students++; const sec = g.sections.get(norm(s.section)); if (sec) sec.students++;
  }
  return [...grades.values()].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))
    .map((g) => ({ ...g, sections: [...g.sections.values()].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true })) }));
}

class SettingsDto { @IsBoolean() studentsOpen: boolean; }

/** YugMinds admins only: overview, schools, teachers, switches. Reads YugMinds; writes only the simulator DB. */
@Controller('admin')
@UseGuards(AuthGuard)
@AdminOnly()
export class AdminController {
  constructor(private ym: YugmindsService, private db: PrismaService, private auth: AuthService) {}

  @Get('overview')
  async overview() {
    const [counts, students, grants, overrides, staffSeen, recent, studentsOpen] = await Promise.all([
      this.ym.counts(),
      this.ym.allStudents(),
      this.db.accessGrant.findMany({ select: { schoolId: true, grade: true, section: true, book: true } }),
      this.db.bookAssignment.findMany({ select: { studentId: true, book: true, off: true } }),
      this.db.simUserSeen.count({ where: { role: { in: ['teacher', 'school_admin'] } } }),
      this.db.accessGrant.findMany({ orderBy: { createdAt: 'desc' }, take: 12 }),
      this.auth.studentsOpen(),
    ]);
    // ponytail: every student × every grant in memory; fine for a few thousand students, precompute per school past that
    const perBook: Record<string, number> = Object.fromEntries(BOOK_IDS.map((b) => [b, 0]));
    const group = <T, K>(xs: T[], key: (x: T) => K) => xs.reduce((m, x) => m.set(key(x), [...(m.get(key(x)) ?? []), x]), new Map<K, T[]>());
    const byStudent = group(overrides, (o) => o.studentId), byPlace = group(students, (s) => s.id);
    let withBooks = 0;
    const per = new Map<string, { students: number; books: Record<string, number> }>(); // school → students placed there, and how many can open each book
    for (const [id, places] of byPlace) {
      const got = studentBooks(grants, places, byStudent.get(id) ?? []);
      got.forEach((b) => { if (b in perBook) perBook[b]++; });
      const sc = per.get(places[0].schoolId) ?? per.set(places[0].schoolId, { students: 0, books: {} }).get(places[0].schoolId)!;
      sc.students++; got.forEach((b) => { sc.books[b] = (sc.books[b] ?? 0) + 1; });
      if (got.size) withBooks++;
    }
    const [schools, people] = await Promise.all([this.ym.schools(), this.ym.usersByIds([...new Set(recent.map((r) => r.assignedBy))])]);
    const school = new Map(schools.map((s) => [s.id, s.name])), by = new Map(people.map((p) => [p.id, p.name]));
    return {
      counts: { ...counts, studentsWithBooks: withBooks, staffSignedIn: staffSeen },
      perBook,
      /** Every school, with how many of its students can open each book (the overview grid). */
      // whole: books pushed to the whole school; classes: books pushed only to some grades/sections there
      coverage: schools.map((s) => { const g = grants.filter((x) => x.schoolId === s.id);
        return { id: s.id, name: s.name, city: s.city, isActive: s.isActive, students: per.get(s.id)?.students ?? 0, books: per.get(s.id)?.books ?? {},
          whole: g.filter((x) => !x.grade).map((x) => x.book), classes: [...new Set(g.filter((x) => x.grade).map((x) => x.book))] }; }),
      recent: recent.map((r) => ({ book: r.book, at: r.createdAt, school: school.get(r.schoolId) ?? r.schoolId, grade: r.grade, section: r.section,
        by: by.get(r.assignedBy) ?? `#${r.assignedBy}` })),
      studentsOpen,
    };
  }

  /** Every school with student/teacher counts and the targets pushed to it. */
  @Get('schools')
  async schools() {
    const [schools, grants] = await Promise.all([this.ym.schools(), this.db.accessGrant.groupBy({ by: ['schoolId'], _count: { _all: true } })]);
    const per = new Map(grants.map((g) => [g.schoolId, g._count._all]));
    return { schools: schools.map((s) => ({ ...s, grants: per.get(s.id) ?? 0 })) };
  }

  /** One school: its teachers (sections, students per section, last simulator sign-in). */
  @Get('schools/:id')
  async school(@Param('id') id: string) {
    const school = await this.ym.school(id);
    if (!school) throw new NotFoundException('School not found');
    const [teachers, students, structure] = await Promise.all([this.ym.schoolTeachers(id), this.ym.students([id]), this.ym.schoolStructure(id)]);
    const seen = new Map((await this.db.simUserSeen.findMany({ where: { userId: { in: teachers.map((t) => t.id) } } })).map((s) => [s.userId, s.lastSeen]));
    return {
      school,
      grades: gradesOf(structure, students),
      teachers: teachers.map((t) => ({
        id: t.id, name: t.name, email: t.email, lastSeen: seen.get(t.id) ?? null,
        sections: t.sections.map((s) => ({ grade: s.grade, section: s.section, students: inTeacherSections([s], students).length })),
      })),
    };
  }

  @Get('settings')
  async settings() {
    return { studentsOpen: await this.auth.studentsOpen() };
  }

  @Put('settings')
  async saveSettings(@Req() req: { simUser: SimUser }, @Body() dto: SettingsDto) {
    await this.db.simSetting.upsert({
      where: { key: 'studentsOpen' },
      create: { key: 'studentsOpen', value: dto.studentsOpen, updatedBy: req.simUser.id },
      update: { value: dto.studentsOpen, updatedBy: req.simUser.id },
    });
    return { studentsOpen: dto.studentsOpen };
  }
}
