-- Apply once to a database that already has order_submissions. Do not rerun init.sql.
ALTER TABLE `order_submissions`
  ADD COLUMN `isAddOn` BOOLEAN NULL,
  ADD COLUMN `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD COLUMN `confirmedAt` DATETIME(3) NULL,
  ADD COLUMN `customerNotes` VARCHAR(500) NULL;

ALTER TABLE `order_items`
  ADD COLUMN `submissionId` CHAR(36) NULL,
  ADD CONSTRAINT `order_items_submissionId_fkey` FOREIGN KEY (`submissionId`)
    REFERENCES `order_submissions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
