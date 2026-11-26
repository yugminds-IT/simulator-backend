-- CreateTable
CREATE TABLE "BookAssignment" (
    "id" TEXT NOT NULL,
    "studentId" INTEGER NOT NULL,
    "book" TEXT NOT NULL,
    "assignedBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookAssignment_studentId_idx" ON "BookAssignment"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "BookAssignment_studentId_book_key" ON "BookAssignment"("studentId", "book");
