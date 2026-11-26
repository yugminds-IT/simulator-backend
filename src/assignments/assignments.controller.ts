import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { ASSIGNABLE_IDS } from '../books';
import { AuthGuard, StaffOnly } from '../auth/auth.guard';
import type { SimUser } from '../auth/auth.service';
import { PrismaService } from '../prisma.service';
import { norm } from '../yugminds/roster';
import { applySectionBooks } from './section-books';
import { YugmindsService } from '../yugminds/yugminds.service';

class AssignDto {
  @IsArray() @ArrayUnique() @ArrayMaxSize(2000) @IsInt({ each: true }) studentIds: number[];
  @IsArray() @IsIn(ASSIGNABLE_IDS, { each: true }) add: string[];
  @IsArray() @IsIn(ASSIGNABLE_IDS, { each: true }) remove: string[];
  /** [schoolId, grade, section] when the whole section's spine was clicked: the change also covers students who join later */
  @IsOptional() @IsArray() @ArrayMinSize(3) @ArrayMaxSize(3) @IsString({ each: true }) section?: string[];
}
type Req = { simUser: SimUser };

@Controller()
@UseGuards(AuthGuard)
export class AssignmentsController {
  constructor(private ym: YugmindsService, private db: PrismaService) {}

  /** Students the caller may assign, each with the books they have now. */
  @StaffOnly()
  @Get('roster')
  async roster(@Req() req: Req, @Query('schoolId') schoolId?: string) {
    if (req.simUser.role === 'admin' && !schoolId) throw new BadRequestException('Pick a school');
    const students = await this.ym.rosterFor(req.simUser, schoolId);
    await applySectionBooks(this.db, students); // newcomers to a section get its books
    const rows = await this.db.bookAssignment.findMany({ where: { studentId: { in: students.map((s) => s.id) }, off: false }, select: { studentId: true, book: true } });
    return { students: students.map((s) => ({ ...s, books: rows.filter((r) => r.studentId === s.id).map((r) => r.book) })) };
  }

  /** Add and/or remove books for many students at once. Every student must be in the caller's roster (admins: any active student). */
  @StaffOnly()
  @Put('assignments')
  async assign(@Req() req: Req, @Body() dto: AssignDto) {
    if (dto.add.some((b) => dto.remove.includes(b))) throw new BadRequestException('A book cannot be added and removed at once');
    const mine = req.simUser.role === 'admin' // admins: any active student
      ? await this.ym.activeStudentIds(dto.studentIds)
      : new Set((await this.ym.rosterFor(req.simUser)).map((s) => s.id));
    if (dto.studentIds.some((id) => !mine.has(id))) throw new ForbiddenException('Some of these students are not in your sections');
    const sec = dto.section && { schoolId: dto.section[0], grade: norm(dto.section[1]), section: norm(dto.section[2]) };
    if (sec) { // the caller must hold this section: one of their own students sits in it
      const roster = await this.ym.rosterFor(req.simUser, req.simUser.role === 'admin' ? sec.schoolId : undefined);
      if (!roster.some((s) => s.schoolId === sec.schoolId && norm(s.grade) === sec.grade && norm(s.section) === sec.section))
        throw new ForbiddenException('That section is not one of yours');
    }
    const by = req.simUser.id, ids = { studentId: { in: dto.studentIds } };
    await this.db.$transaction([
      // whole section: drop its rows; one student: mark the row off, so the section grant does not hand it back
      sec ? this.db.bookAssignment.deleteMany({ where: { ...ids, book: { in: dto.remove } } })
        : this.db.bookAssignment.updateMany({ where: { ...ids, book: { in: dto.remove } }, data: { off: true } }),
      this.db.bookAssignment.createMany({ data: dto.studentIds.flatMap((studentId) => dto.add.map((book) => ({ studentId, book, assignedBy: by }))), skipDuplicates: true }),
      this.db.bookAssignment.updateMany({ where: { ...ids, book: { in: dto.add } }, data: { off: false } }),
      ...(sec ? [
        this.db.sectionBook.deleteMany({ where: { ...sec, book: { in: dto.remove } } }),
        this.db.sectionBook.createMany({ data: dto.add.map((book) => ({ ...sec, book, assignedBy: by })), skipDuplicates: true }),
      ] : []),
    ]);
    return { ok: true };
  }
}
