-- Migrasi DB hosting: skema 26 Nov 2026 -> v1.1.0 (visit token + order_submissions)
-- Jalankan SEKALI di phpMyAdmin (tab SQL) pada database tkjh1984_kel7. Backup (Export) dulu.
-- AlterTable
ALTER TABLE `tables` ADD COLUMN `visitVersion` INTEGER NOT NULL DEFAULT 1;
-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `submissionId` CHAR(36) NULL;
-- CreateTable
CREATE TABLE `order_submissions` (
    `id` CHAR(36) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `visitToken` CHAR(64) NOT NULL,
    `payloadHash` CHAR(64) NOT NULL,
    `isAddOn` BOOLEAN NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `confirmedAt` DATETIME(3) NULL,
    `customerNotes` VARCHAR(500) NULL,
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- AddForeignKey
ALTER TABLE `order_submissions` ADD CONSTRAINT `order_submissions_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_submissionId_fkey` FOREIGN KEY (`submissionId`) REFERENCES `order_submissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
