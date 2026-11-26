-- CreateTable
CREATE TABLE "Progress" (
    "userId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Progress_pkey" PRIMARY KEY ("userId","kind","item")
);

-- CreateIndex
CREATE INDEX "Progress_userId_idx" ON "Progress"("userId");
