import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { inTeacherSections, RosterStudent, TeacherSection } from './roster';

export type YmUser = { id: number; email: string; password: string; role: string; isActive: boolean; deletedAt: Date | null; tokenVersion: number; tenantId: string | null; name: string | null };

/**
 * The only reader of the Yugminds database. Every connection is read-only at the Postgres level,
 * so nothing in the simulator can ever write a Yugminds table.
 */
@Injectable()
export class YugmindsService implements OnModuleDestroy {
  private pool = new Pool({
    connectionString: process.env.YUGMINDS_DATABASE_URL,
    max: 5,
    options: '-c default_transaction_read_only=on',
  });

  onModuleDestroy() { return this.pool.end(); }

  private async rows<T>(sql: string, params: unknown[]): Promise<T[]> {
    return (await this.pool.query(sql, params)).rows as T[];
  }

  private readonly userSql = `SELECT u.id, u.email, u.password, u.role::text AS role, u."isActive", u."deletedAt", u."tokenVersion", u."tenantId", p."fullName" AS name
    FROM "User" u LEFT JOIN "Profile" p ON p."userId" = u.id`;

  async userByEmail(email: string) {
    return (await this.rows<YmUser>(`${this.userSql} WHERE u.email = $1`, [email]))[0] ?? null;
  }

  async userById(id: number) {
    return (await this.rows<YmUser>(`${this.userSql} WHERE u.id = $1`, [id]))[0] ?? null;
  }

  /** false only when the user's school exists and was deactivated (Yugminds blocks sign-in then). */
  async schoolActive(schoolId: string | null) {
    if (!schoolId) return true;
    const [s] = await this.rows<{ isActive: boolean }>(`SELECT "isActive" FROM "School" WHERE id = $1`, [schoolId]);
    return s?.isActive !== false;
  }

  /** Sections a teacher teaches (school, grade, section). */
  teacherSections(teacherId: number) {
    return this.rows<TeacherSection>(
      `SELECT t."schoolId", g.name AS grade, s.name AS section FROM "TeacherSectionAssignment" t
       JOIN "Section" s ON s.id = t."sectionId" JOIN "Grade" g ON g.id = s."gradeId" WHERE t."teacherId" = $1`, [teacherId]);
  }

  /** Schools a school admin runs. */
  async adminSchools(userId: number) {
    return (await this.rows<{ schoolId: string }>(`SELECT "schoolId" FROM "SchoolAdmin" WHERE "userId" = $1`, [userId])).map((s) => s.schoolId);
  }

  /** Students this user may assign books to: a teacher's own sections, or a school admin's whole schools. */
  async rosterFor(user: { id: number; role: string }, schoolId?: string): Promise<RosterStudent[]> {
    if (user.role === 'admin') return schoolId ? this.students([schoolId]) : [];
    if (user.role === 'teacher') {
      const sections = await this.teacherSections(user.id);
      return inTeacherSections(sections, await this.students([...new Set(sections.map((s) => s.schoolId))]));
    }
    if (user.role === 'school_admin') return this.students(await this.adminSchools(user.id));
    return [];
  }

  /** A school's grades and their sections, as set up in YugMinds (names as typed there, e.g. "Grade 5", "Section A"). */
  schoolStructure(schoolId: string) {
    return this.rows<{ grade: string; section: string | null }>(
      `SELECT g.name AS grade, s.name AS section FROM "Grade" g LEFT JOIN "Section" s ON s."gradeId" = g.id
       WHERE g."schoolId" = $1 ORDER BY g.name, s.name`, [schoolId]);
  }

  /** Every active, placed student in every school (overview counts). */
  async allStudents() {
    const ids = (await this.rows<{ id: string }>(`SELECT id FROM "School" WHERE "deletedAt" IS NULL`, [])).map((s) => s.id);
    return this.students(ids);
  }

  /** Active, non-deleted students among these ids (admin may assign any of them). */
  async activeStudentIds(ids: number[]) {
    const r = await this.rows<{ id: number }>(`SELECT id FROM "User" WHERE id = ANY($1) AND role = 'student' AND "isActive" AND "deletedAt" IS NULL`, [ids]);
    return new Set(r.map((x) => x.id));
  }

  // --- admin dashboard (read-only) ---------------------------------------------------------------
  async counts() {
    const [c] = await this.rows<Record<string, string>>(
      `SELECT (SELECT count(*) FROM "School" WHERE "deletedAt" IS NULL AND "isActive") AS schools,
              (SELECT count(*) FROM "User" WHERE role = 'teacher' AND "isActive" AND "deletedAt" IS NULL) AS teachers,
              (SELECT count(*) FROM "User" WHERE role = 'student' AND "isActive" AND "deletedAt" IS NULL) AS students`, []);
    return { schools: +c.schools, teachers: +c.teachers, students: +c.students };
  }

  /** Every school with its active student and teacher counts. */
  schools() {
    return this.rows<{ id: string; name: string; city: string | null; isActive: boolean; students: number; teachers: number }>(
      `SELECT sc.id, sc.name, sc.city, sc."isActive",
         (SELECT count(*)::int FROM "StudentSchool" ss JOIN "User" u ON u.id = ss."studentId"
           WHERE ss."schoolId" = sc.id AND ss."isActive" AND u.role = 'student' AND u."isActive" AND u."deletedAt" IS NULL) AS students,
         (SELECT count(*)::int FROM "TeacherSchool" ts JOIN "User" u ON u.id = ts."teacherId"
           WHERE ts."schoolId" = sc.id AND u."isActive" AND u."deletedAt" IS NULL) AS teachers
       FROM "School" sc WHERE sc."deletedAt" IS NULL ORDER BY sc.name`, []);
  }

  async school(id: string) {
    return (await this.rows<{ id: string; name: string; city: string | null; isActive: boolean }>(
      `SELECT id, name, city, "isActive" FROM "School" WHERE id = $1 AND "deletedAt" IS NULL`, [id]))[0] ?? null;
  }

  /** Teachers of a school with the sections they teach there. */
  async schoolTeachers(schoolId: string) {
    const teachers = await this.rows<{ id: number; name: string; email: string }>(
      `SELECT u.id, COALESCE(p."fullName", u.email) AS name, u.email FROM "TeacherSchool" ts JOIN "User" u ON u.id = ts."teacherId"
       LEFT JOIN "Profile" p ON p."userId" = u.id WHERE ts."schoolId" = $1 AND u."isActive" AND u."deletedAt" IS NULL ORDER BY name`, [schoolId]);
    const sections = await this.rows<TeacherSection & { teacherId: number }>(
      `SELECT t."teacherId", t."schoolId", g.name AS grade, s.name AS section FROM "TeacherSectionAssignment" t
       JOIN "Section" s ON s.id = t."sectionId" JOIN "Grade" g ON g.id = s."gradeId" WHERE t."schoolId" = $1 ORDER BY g.name, s.name`, [schoolId]);
    return teachers.map((t) => ({ ...t, sections: sections.filter((s) => s.teacherId === t.id) }));
  }

  /** Name/email/role for ids (activity feed). */
  usersByIds(ids: number[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.rows<{ id: number; name: string; email: string; role: string }>(
      `SELECT u.id, COALESCE(p."fullName", u.email) AS name, u.email, u.role::text AS role FROM "User" u
       LEFT JOIN "Profile" p ON p."userId" = u.id WHERE u.id = ANY($1)`, [ids]);
  }

  /** Name, role and school for anyone (students: their active school; staff: their tenant school). */
  people(ids: number[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.rows<{ id: number; name: string; email: string; role: string; school: string | null }>(
      `SELECT u.id, COALESCE(p."fullName", u.email) AS name, u.email, u.role::text AS role,
         COALESCE((SELECT sc.name FROM "StudentSchool" ss JOIN "School" sc ON sc.id = ss."schoolId" WHERE ss."studentId" = u.id AND ss."isActive" LIMIT 1),
                  (SELECT sc.name FROM "School" sc WHERE sc.id = u."tenantId")) AS school
       FROM "User" u LEFT JOIN "Profile" p ON p."userId" = u.id WHERE u.id = ANY($1)`, [ids]);
  }

  /** Where these students sit now (school, grade, section), for grants. */
  placements(studentIds: number[]) {
    return this.rows<{ id: number; schoolId: string; grade: string | null; section: string | null }>(
      `SELECT "studentId" AS id, "schoolId", grade, section FROM "StudentSchool" WHERE "studentId" = ANY($1) AND "isActive"`, [studentIds]);
  }

  students(schoolIds: string[]) {
    if (!schoolIds.length) return Promise.resolve([]);
    return this.rows<RosterStudent>(
      `SELECT u.id, u.email, COALESCE(p."fullName", u.email) AS name, ss."schoolId", sc.name AS school, ss.grade, ss.section
       FROM "StudentSchool" ss JOIN "User" u ON u.id = ss."studentId" JOIN "School" sc ON sc.id = ss."schoolId"
       LEFT JOIN "Profile" p ON p."userId" = u.id
       WHERE ss."schoolId" = ANY($1) AND ss."isActive" AND u."isActive" AND u."deletedAt" IS NULL AND u.role = 'student'
       ORDER BY sc.name, ss.grade, ss.section, name`, [schoolIds]);
  }
}
