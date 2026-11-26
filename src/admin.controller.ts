import { Body, Controller, Get, NotFoundException, Param, Put, Req, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { ASSIGNABLE_IDS } from './books';
import { AdminOnly, AuthGuard } from './auth/auth.guard';
import { AuthService, type SimUser } from './auth/auth.service';
import { PrismaService } from './prisma.service';
import { inTeacherSections } from './yugminds/roster';
import { YugmindsService } from './yugminds/yugminds.service';

class SettingsDto { @IsBoolean() studentsOpen: boolean; }

/** YugMinds admins only: overview, schools, teachers, switches. Reads YugMinds; writes only the simulator DB. */
@Controller('admin')
@UseGuards(AuthGuard)
@AdminOnly()
export class AdminController {
  constructor(private ym: YugmindsService, private db: PrismaService, private auth: AuthService) {}

  @Get('overview')
  async overview() {
    const [counts, perBook, withBooks, staffSeen, recent, studentsOpen] = await Promise.all([
      this.ym.counts(),
      this.db.bookAssignment.groupBy({ by: ['book'], where: { off: false }, _count: { _all: true } }),
      this.db.bookAssignment.findMany({ where: { off: false }, distinct: ['studentId'], select: { studentId: true } }),
      this.db.simUserSeen.count({ where: { role: { in: ['teacher', 'school_admin'] } } }),
      this.db.bookAssignment.findMany({ where: { off: false }, orderBy: { createdAt: 'desc' }, take: 12 }),
      this.auth.studentsOpen(),
    ]);
    const people = new Map((await this.ym.usersByIds([...new Set(recent.flatMap((r) => [r.studentId, r.assignedBy]))])).map((u) => [u.id, u]));
    const schoolOf = new Map((await this.ym.schoolOf(recent.map((r) => r.studentId))).map((s) => [s.studentId, s.school]));
    return {
      counts: { ...counts, studentsWithBooks: withBooks.length, staffSignedIn: staffSeen },
      perBook: Object.fromEntries(ASSIGNABLE_IDS.map((b) => [b, perBook.find((p) => p.book === b)?._count._all ?? 0])),
      recent: recent.map((r) => ({ book: r.book, at: r.createdAt, student: people.get(r.studentId)?.name ?? `#${r.studentId}`,
        school: schoolOf.get(r.studentId) ?? null, by: people.get(r.assignedBy)?.name ?? `#${r.assignedBy}` })),
      studentsOpen,
    };
  }

  /** Every school with student/teacher counts and how many students already have a book. */
  @Get('schools')
  async schools() {
    const [schools, withBooks] = await Promise.all([
      this.ym.schools(),
      this.db.bookAssignment.findMany({ where: { off: false }, distinct: ['studentId'], select: { studentId: true } }),
    ]);
    const per = new Map<string, number>();
    for (const s of await this.ym.schoolOf(withBooks.map((w) => w.studentId))) per.set(s.schoolId, (per.get(s.schoolId) ?? 0) + 1);
    return { schools: schools.map((s) => ({ ...s, withBooks: per.get(s.id) ?? 0 })) };
  }

  /** One school: its teachers (sections, students per section, last simulator sign-in). */
  @Get('schools/:id')
  async school(@Param('id') id: string) {
    const school = await this.ym.school(id);
    if (!school) throw new NotFoundException('School not found');
    const [teachers, students] = await Promise.all([this.ym.schoolTeachers(id), this.ym.students([id])]);
    const seen = new Map((await this.db.simUserSeen.findMany({ where: { userId: { in: teachers.map((t) => t.id) } } })).map((s) => [s.userId, s.lastSeen]));
    return {
      school,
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
