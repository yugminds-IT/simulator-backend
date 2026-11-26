-- DEV/TEST ONLY: a tiny Yugminds-shaped database (only the tables/columns the simulator reads).
-- Load into a throwaway local DB and point YUGMINDS_DATABASE_URL at it. Never run against the real Yugminds DB.
-- Every account's password: SimTest#2026
--   teacher@sim.test (Section A of Grade 5) · schooladmin@sim.test · student.a@sim.test (5-A) · student.b@sim.test (5-B)
--   closed@sim.test (school deactivated → 403) · inactive@sim.test (inactive → 401) · admin@sim.test (YugMinds admin)
CREATE TYPE "Role" AS ENUM ('admin', 'school_admin', 'teacher', 'student');
CREATE TABLE "School" (id text PRIMARY KEY, name text NOT NULL, "isActive" boolean NOT NULL DEFAULT true, city text, "deletedAt" timestamp);
CREATE TABLE "User" (id serial PRIMARY KEY, email text UNIQUE NOT NULL, password text NOT NULL, role "Role" NOT NULL,
  "isActive" boolean NOT NULL DEFAULT true, "deletedAt" timestamp, "tokenVersion" int NOT NULL DEFAULT 0, "tenantId" text);
CREATE TABLE "Profile" (id text PRIMARY KEY, "userId" int UNIQUE NOT NULL, "fullName" text);
CREATE TABLE "Grade" (id text PRIMARY KEY, "schoolId" text NOT NULL, name text NOT NULL);
CREATE TABLE "Section" (id text PRIMARY KEY, "gradeId" text NOT NULL, name text NOT NULL);
CREATE TABLE "TeacherSectionAssignment" (id text PRIMARY KEY, "teacherId" int NOT NULL, "sectionId" text NOT NULL, "schoolId" text NOT NULL, status text DEFAULT 'active');
CREATE TABLE "StudentSchool" (id text PRIMARY KEY, "studentId" int NOT NULL, "schoolId" text NOT NULL, grade text, section text, "isActive" boolean NOT NULL DEFAULT true);
CREATE TABLE "SchoolAdmin" (id text PRIMARY KEY, "userId" int NOT NULL, "schoolId" text NOT NULL);

INSERT INTO "School" (id, name, "isActive", city) VALUES ('s1', 'Demo School', true, 'Hyderabad'), ('s2', 'Closed School', false, 'Pune');
INSERT INTO "User" (id, email, password, role, "isActive", "tenantId") VALUES
  (1, 'teacher@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'teacher', true, 's1'),
  (2, 'schooladmin@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'school_admin', true, 's1'),
  (3, 'student.a@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'student', true, 's1'),
  (4, 'student.b@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'student', true, 's1'),
  (5, 'closed@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'student', true, 's2'),
  (6, 'inactive@sim.test', '$2b$10$W/tfk6VwoFmlHh82JOZ2Me./UPMaRWMah/TaBZS6X4FnwUie5rs6C', 'student', false, 's1');
SELECT setval('"User_id_seq"', 6);
INSERT INTO "Profile" VALUES ('p1', 1, 'Tara Teacher'), ('p2', 2, 'Sam Admin'), ('p3', 3, 'Asha Student'), ('p4', 4, 'Bala Student');
INSERT INTO "Grade" VALUES ('g5', 's1', '5');
INSERT INTO "Section" VALUES ('secA', 'g5', 'Section A'), ('secB', 'g5', 'Section B');
INSERT INTO "TeacherSectionAssignment" VALUES ('t1', 1, 'secA', 's1', 'active');
INSERT INTO "StudentSchool" VALUES ('e3', 3, 's1', '5', 'A', true), ('e4', 4, 's1', '5', 'Section B', true), ('e5', 5, 's2', '5', 'A', true);
INSERT INTO "SchoolAdmin" VALUES ('a2', 2, 's1');
-- admin@sim.test (YugMinds admin: every school) — added for the admin dashboard
INSERT INTO "User" (id, email, password, role, "isActive", "tenantId") SELECT 7, 'admin@sim.test', password, 'admin', true, NULL FROM "User" WHERE id = 1;
INSERT INTO "Profile" VALUES ('p7', 7, 'Ada Admin');
CREATE TABLE IF NOT EXISTS "TeacherSchool" (id text PRIMARY KEY, "teacherId" int NOT NULL, "schoolId" text NOT NULL);
INSERT INTO "TeacherSchool" VALUES ('ts1', 1, 's1');
SELECT setval('"User_id_seq"', 7);
