import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { ASSIGNABLE_IDS, BOOK_IDS } from '../books';
import { applySectionBooks } from '../assignments/section-books';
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

  /** Admins open every book; teachers and school admins every assignable one; a student only what was assigned. */
  async booksFor(user: SimUser) {
    if (user.role === 'admin') return BOOK_IDS;
    if (STAFF.includes(user.role)) return ASSIGNABLE_IDS;
    await applySectionBooks(this.db, await this.ym.placement(user.id)); // joined a section after its books were given
    const rows = await this.db.bookAssignment.findMany({ where: { studentId: user.id, off: false }, select: { book: true } });
    return ASSIGNABLE_IDS.filter((b) => rows.some((r) => r.book === b));
  }
}
