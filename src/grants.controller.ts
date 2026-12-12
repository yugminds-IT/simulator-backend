import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsString, MaxLength, ValidateNested } from 'class-validator';
import { covers } from './access';
import { BOOK_IDS } from './books';
import { AdminOnly, AuthGuard } from './auth/auth.guard';
import type { SimUser } from './auth/auth.service';
import { PrismaService } from './prisma.service';
import { norm } from './yugminds/roster';
import { YugmindsService } from './yugminds/yugminds.service';

/** Who a push is for: a school, one grade in it (section ''), or one section (grade and section). '' grade = the whole school. */
class Target {
  @IsString() @MaxLength(64) schoolId: string;
  @IsString() @MaxLength(40) grade: string;
  @IsString() @MaxLength(40) section: string;
}
class PushDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => Target) targets: Target[];
  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(BOOK_IDS, { each: true }) books: string[];
}
class EditDto extends Target {
  @IsArray() @ArrayUnique() @IsIn(BOOK_IDS, { each: true }) books: string[];
}
class RevokeDto { @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @IsString({ each: true }) ids: string[]; }
type Req = { simUser: SimUser };

/** Normalised like the stored rows; a section needs its grade. */
function clean(t: Target) {
  const grade = norm(t.grade), section = norm(t.section);
  if (section && !grade) throw new BadRequestException('A section needs its grade');
  return { schoolId: t.schoolId, grade, section };
}

/** YugMinds admins: push books to schools / grades / sections, change what a target has, take pushes back. Writes only the simulator DB. */
@Controller('admin/grants')
@UseGuards(AuthGuard)
@AdminOnly()
export class GrantsController {
  constructor(private ym: YugmindsService, private db: PrismaService) {}

  /** Every push (or one school's), one entry per target with its books and how many students it reaches now. */
  @Get()
  async list(@Query('schoolId') schoolId?: string) {
    const rows = await this.db.accessGrant.findMany({ where: schoolId ? { schoolId } : {}, orderBy: { createdAt: 'desc' } });
    const [schools, students, people] = await Promise.all([
      this.ym.schools(),
      schoolId ? this.ym.students([schoolId]) : this.ym.allStudents(),
      this.ym.usersByIds([...new Set(rows.map((r) => r.assignedBy))]),
    ]);
    const name = new Map(schools.map((s) => [s.id, s.name])), by = new Map(people.map((p) => [p.id, p.name]));
    const targets = new Map<string, { schoolId: string; school: string; grade: string; section: string; students: number; books: { id: string; book: string; by: string; at: Date }[] }>();
    for (const r of rows) {
      const k = `${r.schoolId}|${r.grade}|${r.section}`;
      if (!targets.has(k)) targets.set(k, { schoolId: r.schoolId, school: name.get(r.schoolId) ?? r.schoolId, grade: r.grade, section: r.section,
        students: students.filter((s) => covers(r, s)).length, books: [] });
      targets.get(k)!.books.push({ id: r.id, book: r.book, by: by.get(r.assignedBy) ?? `#${r.assignedBy}`, at: r.createdAt });
    }
    return { targets: [...targets.values()] };
  }

  /** The push: every book to every target. Books a target already has are left as they are. */
  @Post()
  async push(@Req() req: Req, @Body() dto: PushDto) {
    const targets = dto.targets.map(clean), known = new Set((await this.ym.schools()).map((s) => s.id));
    if (targets.some((t) => !known.has(t.schoolId))) throw new NotFoundException('School not found');
    const { count } = await this.db.accessGrant.createMany({
      data: targets.flatMap((t) => dto.books.map((book) => ({ ...t, book, assignedBy: req.simUser.id }))), skipDuplicates: true });
    return { created: count };
  }

  /** Set exactly which books one target has (an empty list takes them all back). */
  @Put()
  async edit(@Req() req: Req, @Body() dto: EditDto) {
    const t = clean(dto);
    if (dto.books.length && !(await this.ym.school(t.schoolId))) throw new NotFoundException('School not found');
    await this.db.$transaction([
      this.db.accessGrant.deleteMany({ where: { ...t, book: { notIn: dto.books } } }),
      this.db.accessGrant.createMany({ data: dto.books.map((book) => ({ ...t, book, assignedBy: req.simUser.id })), skipDuplicates: true }),
    ]);
    return { ok: true };
  }

  @Delete()
  async revoke(@Body() dto: RevokeDto) {
    const { count } = await this.db.accessGrant.deleteMany({ where: { id: { in: dto.ids } } });
    return { removed: count };
  }
}
