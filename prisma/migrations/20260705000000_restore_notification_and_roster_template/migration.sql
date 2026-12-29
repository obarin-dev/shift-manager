-- 履歴から欠落していた変更を復元する。
--
-- Notification / RosterTemplate / Nursery.holiday_settings_confirmed は
-- prisma db push で実 DB に直接当てられ、migration が作られていなかった。
-- そのため migrate deploy だけを実行する本番ではテーブルが作られず壊れる。
--
-- 既存の開発 DB には適用済みなので、prisma migrate resolve --applied で
-- 適用済みとして記録すること（そのまま実行すると重複エラーになる）。
-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('shift_published', 'request_status_changed');

-- AlterTable
ALTER TABLE "Nursery" ADD COLUMN     "holiday_settings_confirmed" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "open_time" DROP NOT NULL,
ALTER COLUMN "close_time" DROP NOT NULL;

-- CreateTable
CREATE TABLE "RosterTemplate" (
    "id" TEXT NOT NULL,
    "nursery_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "nursery_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "related_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RosterTemplate_nursery_id_key" ON "RosterTemplate"("nursery_id");

-- CreateIndex
CREATE INDEX "Notification_staff_id_is_read_idx" ON "Notification"("staff_id", "is_read");

-- CreateIndex
CREATE INDEX "Notification_nursery_id_idx" ON "Notification"("nursery_id");

-- AddForeignKey
ALTER TABLE "RosterTemplate" ADD CONSTRAINT "RosterTemplate_nursery_id_fkey" FOREIGN KEY ("nursery_id") REFERENCES "Nursery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_nursery_id_fkey" FOREIGN KEY ("nursery_id") REFERENCES "Nursery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

