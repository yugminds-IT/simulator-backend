-- CreateTable
CREATE TABLE "SimUserSeen" (
    "userId" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SimUserSeen_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SimSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SimSetting_pkey" PRIMARY KEY ("key")
);
