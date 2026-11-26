-- AlterTable
ALTER TABLE "BookAssignment" ADD COLUMN     "off" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SectionBook" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "book" TEXT NOT NULL,
    "assignedBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SectionBook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SectionBook_schoolId_idx" ON "SectionBook"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "SectionBook_schoolId_grade_section_book_key" ON "SectionBook"("schoolId", "grade", "section", "book");
