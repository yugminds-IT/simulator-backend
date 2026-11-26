import { BadRequestException, Body, Controller, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsOptional, Matches } from 'class-validator';
import { AdminOnly, AuthGuard, StaffOnly } from '../auth/auth.guard';
import type { SimUser } from '../auth/auth.service';
import { PrismaService } from '../prisma.service';
import { YugmindsService } from '../yugminds/yugminds.service';

const ID = /^[a-z0-9_-]{1,48}$/i; // lesson and part ids from the frontend bundle
class ProgressDto {
  @IsOptional() @IsArray() @ArrayMaxSize(500) @Matches(ID, { each: true }) addLessons?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @Matches(ID, { each: true }) removeLessons?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @Matches(ID, { each: true }) addParts?: string[];
}
type Req = { simUser: SimUser };

/** Lessons finished and parts explored, saved per signed-in user (students, teachers, admins alike). Writes only the simulator DB. */
@Controller()
@UseGuards(AuthGuard)
export class ProgressController {
  constructor(private db: PrismaService, private ym: YugmindsService) {}

  @Get('progress')
  async mine(@Req() req: Req) {
    const rows = await this.db.progress.findMany({ where: { userId: req.simUser.id }, select: { kind: true, item: true } });
    return { lessons: rows.filter((r) => r.kind === 'lesson').map((r) => r.item), parts: rows.filter((r) => r.kind === 'part').map((r) => r.item) };
  }

  @Put('progress')
  async save(@Req() req: Req, @Body() dto: ProgressDto) {
    const add = [...(dto.addLessons ?? []).map((item) => ({ kind: 'lesson', item })), ...(dto.addParts ?? []).map((item) => ({ kind: 'part', item }))];
    const remove = dto.removeLessons ?? [];
    if (remove.some((x) => dto.addLessons?.includes(x))) throw new BadRequestException('A lesson cannot be added and removed at once');
    const userId = req.simUser.id;
    await this.db.$transaction([
      this.db.progress.deleteMany({ where: { userId, kind: 'lesson', item: { in: remove } } }),
      this.db.progress.createMany({ data: add.map((a) => ({ userId, ...a })), skipDuplicates: true }),
    ]);
    return { ok: true };
  }

  /** Teachers: students in their sections; school admins: their school; admins: one school (?schoolId). Everyone on the roster, started or not. */
  @StaffOnly()
  @Get('progress/students')
  async students(@Req() req: Req, @Query('schoolId') schoolId?: string) {
    if (req.simUser.role === 'admin' && !schoolId) throw new BadRequestException('Pick a school');
    const roster = await this.ym.rosterFor(req.simUser, schoolId);
    const by = await this.byUser(roster.map((s) => s.id));
    return { people: roster.map((s) => ({ id: s.id, name: s.name, grade: s.grade, section: s.section,
      last: by.get(s.id)?.last ?? null, lessons: by.get(s.id)?.lessons ?? [], parts: by.get(s.id)?.parts ?? [] })) };
  }

  /** userId → lessons finished, parts opened, latest activity (all users, or just these). */
  private async byUser(ids?: number[]) {
    const rows = await this.db.progress.findMany({ where: ids ? { userId: { in: ids } } : {}, orderBy: { at: 'desc' }, take: 100_000 });
    const by = new Map<number, { lessons: string[]; parts: string[]; last: Date }>();
    for (const r of rows) {
      const u = by.get(r.userId) ?? by.set(r.userId, { lessons: [], parts: [], last: r.at }).get(r.userId)!;
      (r.kind === 'lesson' ? u.lessons : u.parts).push(r.item);
    }
    return by;
  }

  /** YugMinds admins: everyone who has started, with what they finished and opened, newest activity first. */
  @AdminOnly()
  @Get('admin/progress')
  async everyone() {
    const by = await this.byUser(); // ponytail: one read, fine for thousands of users; page by school if it grows past that
    const people = new Map((await this.ym.people([...by.keys()])).map((p) => [p.id, p]));
    return {
      people: [...by].map(([id, p]) => ({ id, name: people.get(id)?.name ?? `#${id}`, role: people.get(id)?.role ?? 'unknown',
        school: people.get(id)?.school ?? null, last: p.last, lessons: p.lessons, parts: p.parts })),
    };
  }
}
