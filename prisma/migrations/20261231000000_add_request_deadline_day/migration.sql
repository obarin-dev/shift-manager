-- AlterTable
-- 翌月分の希望の締切日（毎月 ○ 日）。null は「決めていない」。既存の行は null になる。
ALTER TABLE "Nursery" ADD COLUMN "request_deadline_day" INTEGER;
