import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt } from 'class-validator';
import { granted, studentBooks } from '../access';
import { BOOK_IDS } from '../books';
import { AuthGuard, StaffOnly } from '../auth/auth.guard';
import { AuthService, type SimUser } from '../auth/auth.service';
import { PrismaService } from '../prisma.service';
import { YugmindsService } from '../yugminds/yugminds.service';

class AssignDto {
  @IsArray() @ArrayUnique() @ArrayMaxSize(2000) @IsInt({ each: true }) studentIds: number[];
  @IsArray() @IsIn(BOOK_IDS, { each: true }) add: string[];
  @IsArray() @IsIn(BOOK_IDS, { each: true }) remove: string[];
}
type Req = { simUser: SimUser };

/**
 * Per-student changes on top of the admin's grants (BookAssignment rows). Teachers and school admins can switch a granted
 * book off or back on for their own students; only an admin can give one student a book outside any grant.
 */
@Controller()
@UseGuards(AuthGuard)
export class AssignmentsController {
  constructor(private ym: YugmindsService, private db: PrismaService, private auth: AuthService) {}

  /** Students the caller may manage, each with the books they can open (books) and the books granted to their section (granted). */
  @StaffOnly()
  @Get('roster')
  async roster(@Req() req: Req, @Query('schoolId') schoolId?: string) {
    if (req.simUser.role === 'admin' && !schoolId) throw new BadRequestException('Pick a school');
    const students = await this.ym.rosterFor(req.simUser, schoolId);
    const grants = await this.auth.grants([...new Set(students.map((s) => s.schoolId))]);
    const rows = await this.db.bookAssignment.findMany({ where: { studentId: { in: students.map((s) => s.id) } }, select: { studentId: true, book: true, off: true } });
    return { students: students.map((s) => ({ ...s,
      books: [...studentBooks(grants, [s], rows.filter((r) => r.studentId === s.id))],
      granted: [...granted(grants, [s])] })) };
  }

  /** Switch books on/off for many students at once. Every student must be in the caller's roster (admins: any active student). */
  @StaffOnly()
  @Put('assignments')
  async assign(@Req() req: Req, @Body() dto: AssignDto) {
    if (dto.add.some((b) => dto.remove.includes(b))) throw new BadRequestException('A book cannot be added and removed at once');
    const admin = req.simUser.role === 'admin';
    const mine = admin
      ? await this.ym.activeStudentIds(dto.studentIds)
      : new Set((await this.ym.rosterFor(req.simUser)).map((s) => s.id));
    if (dto.studentIds.some((id) => !mine.has(id))) throw new ForbiddenException('Some of these students are not in your sections');
    const places = await this.ym.placements(dto.studentIds);
    const grants = await this.auth.grants([...new Set(places.map((p) => p.schoolId))]);
    // Each touched (student, book) ends in one state: granted+on → no row, granted+off → off row, extra → on row, not granted+off → no row.
    const data: { studentId: number; book: string; off: boolean; assignedBy: number }[] = [];
    for (const studentId of dto.studentIds) {
      const lic = granted(grants, places.filter((p) => p.id === studentId));
      for (const book of dto.add) if (!lic.has(book)) {
        if (!admin) throw new ForbiddenException('That book has not been given to this section yet');
        data.push({ studentId, book, off: false, assignedBy: req.simUser.id });
      }
      for (const book of dto.remove) if (lic.has(book)) data.push({ studentId, book, off: true, assignedBy: req.simUser.id });
    }
    await this.db.$transaction([
      this.db.bookAssignment.deleteMany({ where: { studentId: { in: dto.studentIds }, book: { in: [...dto.add, ...dto.remove] } } }),
      this.db.bookAssignment.createMany({ data }),
    ]);
    return { ok: true };
  }
}
