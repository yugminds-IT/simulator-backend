import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { granted, schoolBooks, studentBooks, type Grant } from '../access';
import { BOOK_IDS } from '../books';
import { PrismaService } from '../prisma.service';
import { YmUser, YugmindsService } from '../yugminds/yugminds.service';

export const STAFF = ['teacher', 'school_admin', 'admin'];

export type SimUser = { id: number; email: string; name: string; role: string };

@Injectable()
export class AuthService {
  constructor(private ym: YugmindsService, private jwt: JwtService, private db: PrismaService) {}

  /** Same rules as Yugminds login: generic 401 for wrong email/password/inactive, 403 for a deactivated school. */
  async login(email: string, password: string) {
    const u = await this.ym.userByEmail(email);
    const ok = u && u.isActive && !u.deletedAt && (await bcrypt.compare(password, u.password));
    if (!ok) throw new UnauthorizedException('Invalid email or password');
    const user = await this.check(u);
    await this.db.simUserSeen.upsert({ where: { userId: u.id }, create: { userId: u.id, role: u.role }, update: { role: u.role, lastSeen: new Date() } });
    return { user, token: await this.jwt.signAsync({ sub: u.id, tv: u.tokenVersion }) };
  }

  /** Re-read on every request: a Yugminds deactivation or password change (tokenVersion bump) ends the session. */
  async fromToken(token?: string): Promise<SimUser> {
    if (!token) throw new UnauthorizedException();
    const p = await this.jwt.verifyAsync<{ sub: number; tv: number }>(token).catch(() => null);
    const u = p && (await this.ym.userById(p.sub));
    if (!u || !u.isActive || u.deletedAt || u.tokenVersion !== p.tv) throw new UnauthorizedException();
    return this.check(u);
  }

  private async check(u: YmUser): Promise<SimUser> {
    if (u.role === 'student' && !(await this.studentsOpen())) throw new ForbiddenException('Student sign-in is not open yet. Please check with your teacher.');
    if (!STAFF.includes(u.role) && u.role !== 'student') throw new ForbiddenException('This account cannot use the simulator');
    if (u.role !== 'admin' && !(await this.ym.schoolActive(u.tenantId)))
      throw new ForbiddenException('This school has been deactivated. Please contact your administrator.');
    return { id: u.id, email: u.email, name: u.name || u.email, role: u.role };
  }

  /** Admin switch (Settings tab). Off until an admin opens student sign-in. */
  async studentsOpen() {
    return (await this.db.simSetting.findUnique({ where: { key: 'studentsOpen' } }))?.value === true;
  }

  /** Grants in these schools. */
  grants(schoolIds: string[]): Promise<Grant[]> {
    if (!schoolIds.length) return Promise.resolve([]);
    return this.db.accessGrant.findMany({ where: { schoolId: { in: schoolIds } }, select: { schoolId: true, grade: true, section: true, book: true } });
  }

  /** Admins open every book; a teacher what was pushed to their sections; a school admin what was pushed anywhere in their school;
   *  a student what was pushed to their section, plus extras, minus books switched off for them. */
  async booksFor(user: SimUser) {
    if (user.role === 'admin') return BOOK_IDS;
    let got: Set<string>;
    if (user.role === 'teacher') {
      const sections = await this.ym.teacherSections(user.id);
      got = granted(await this.grants(sections.map((s) => s.schoolId)), sections);
    } else if (user.role === 'school_admin') {
      const schools = await this.ym.adminSchools(user.id);
      got = schoolBooks(await this.grants(schools), schools);
    } else {
      const places = await this.ym.placements([user.id]);
      const overrides = await this.db.bookAssignment.findMany({ where: { studentId: user.id }, select: { book: true, off: true } });
      got = studentBooks(await this.grants(places.map((p) => p.schoolId)), places, overrides);
    }
    return BOOK_IDS.filter((b) => got.has(b));
  }
}
