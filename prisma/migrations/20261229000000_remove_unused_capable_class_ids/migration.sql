-- AlterTable
-- capable_class_ids はアプリから一度も書き込まれず（常に空配列）、
-- 読み出して判断に使う箇所も無かったため削除する。
-- 職員とクラスの対応は ClassroomStaff 中間テーブルが担う。
ALTER TABLE "Staff" DROP COLUMN "capable_class_ids";
