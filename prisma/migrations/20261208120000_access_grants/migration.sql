-- Section books become admin pushes that can also cover a whole grade ('' section) or a whole school ('' grade and section).
ALTER TABLE "SectionBook" RENAME TO "AccessGrant";
ALTER TABLE "AccessGrant" RENAME CONSTRAINT "SectionBook_pkey" TO "AccessGrant_pkey";
ALTER INDEX "SectionBook_schoolId_idx" RENAME TO "AccessGrant_schoolId_idx";
ALTER INDEX "SectionBook_schoolId_grade_section_book_key" RENAME TO "AccessGrant_schoolId_grade_section_book_key";
