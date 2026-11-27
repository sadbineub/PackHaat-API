-- Phase 6 review-only. Requires the reviewed Phase 5 identity schema.
-- Approval is required for the SQL and a specific target before deployment.
-- CreateTable
CREATE TABLE `vendor_applications` (
    `id` CHAR(36) NOT NULL,
    `applicant_id` CHAR(36) NOT NULL,
    `active_applicant_id` CHAR(36) NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'DRAFT',
    `legal_name` VARCHAR(200) NULL,
    `display_name` VARCHAR(150) NULL,
    `business_type` VARCHAR(64) NULL,
    `registration_number` VARCHAR(100) NULL,
    `business_email` VARCHAR(254) NULL,
    `business_phone` VARCHAR(32) NULL,
    `address` VARCHAR(500) NULL,
    `district` VARCHAR(100) NULL,
    `administrative_area` VARCHAR(100) NULL,
    `postal_code` VARCHAR(20) NULL,
    `description` TEXT NULL,
    `website` VARCHAR(512) NULL,
    `established_on` DATE NULL,
    `submitted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vendor_applications_active_applicant_id_key`(`active_applicant_id`),
    INDEX `vendor_applications_applicant_id_created_at_id_idx`(`applicant_id`, `created_at`, `id`),
    INDEX `vendor_applications_status_created_at_id_idx`(`status`, `created_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendors` (
    `id` CHAR(36) NOT NULL,
    `application_id` CHAR(36) NOT NULL,
    `status` ENUM('ACTIVE', 'SUSPENDED', 'INACTIVE', 'CLOSED') NOT NULL DEFAULT 'ACTIVE',
    `legal_name` VARCHAR(200) NOT NULL,
    `display_name` VARCHAR(150) NOT NULL,
    `business_type` VARCHAR(64) NOT NULL,
    `registration_number` VARCHAR(100) NULL,
    `business_email` VARCHAR(254) NOT NULL,
    `business_phone` VARCHAR(32) NOT NULL,
    `address` VARCHAR(500) NOT NULL,
    `district` VARCHAR(100) NOT NULL,
    `administrative_area` VARCHAR(100) NOT NULL,
    `postal_code` VARCHAR(20) NULL,
    `description` TEXT NULL,
    `website` VARCHAR(512) NULL,
    `established_on` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vendors_application_id_key`(`application_id`),
    INDEX `vendors_status_created_at_id_idx`(`status`, `created_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_roles` (
    `id` CHAR(36) NOT NULL,
    `vendor_id` CHAR(36) NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `name` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `vendor_roles_vendor_id_id_key`(`vendor_id`, `id`),
    UNIQUE INDEX `vendor_roles_vendor_id_code_key`(`vendor_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_role_permissions` (
    `role_id` CHAR(36) NOT NULL,
    `permission_id` CHAR(36) NOT NULL,

    INDEX `vendor_role_permissions_permission_id_idx`(`permission_id`),
    PRIMARY KEY (`role_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_memberships` (
    `id` CHAR(36) NOT NULL,
    `vendor_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `role_id` CHAR(36) NOT NULL,
    `status` ENUM('ACTIVE', 'SUSPENDED', 'REMOVED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `vendor_memberships_vendor_id_role_id_status_idx`(`vendor_id`, `role_id`, `status`),
    INDEX `vendor_memberships_user_id_status_vendor_id_idx`(`user_id`, `status`, `vendor_id`),
    UNIQUE INDEX `vendor_memberships_vendor_id_user_id_key`(`vendor_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_staff_invitations` (
    `id` CHAR(36) NOT NULL,
    `vendor_id` CHAR(36) NOT NULL,
    `role_id` CHAR(36) NOT NULL,
    `inviter_id` CHAR(36) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `digest` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `accepted_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `vendor_staff_invitations_digest_key`(`digest`),
    INDEX `vendor_staff_invitations_vendor_id_email_accepted_at_revoked_idx`(`vendor_id`, `email`, `accepted_at`, `revoked_at`),
    INDEX `vendor_staff_invitations_expires_at_idx`(`expires_at`),
    INDEX `vendor_staff_invitations_vendor_id_role_id_idx`(`vendor_id`, `role_id`),
    INDEX `vendor_staff_invitations_inviter_id_idx`(`inviter_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_document_types` (
    `code` VARCHAR(64) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_document_rules` (
    `type_code` VARCHAR(64) NOT NULL,
    `business_type` VARCHAR(64) NOT NULL,
    `requirement` ENUM('REQUIRED', 'OPTIONAL') NOT NULL,

    INDEX `vendor_document_rules_business_type_idx`(`business_type`),
    PRIMARY KEY (`type_code`, `business_type`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_documents` (
    `id` CHAR(36) NOT NULL,
    `application_id` CHAR(36) NOT NULL,
    `type_code` VARCHAR(64) NOT NULL,
    `storage_key` VARCHAR(200) NULL,
    `content_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER UNSIGNED NOT NULL,
    `status` ENUM('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewer_id` CHAR(36) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `rejection_reason` VARCHAR(500) NULL,
    `expires_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `vendor_documents_storage_key_key`(`storage_key`),
    INDEX `vendor_documents_application_id_type_code_submitted_at_id_idx`(`application_id`, `type_code`, `submitted_at`, `id`),
    INDEX `vendor_documents_status_expires_at_idx`(`status`, `expires_at`),
    INDEX `vendor_documents_reviewer_id_idx`(`reviewer_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shops` (
    `id` CHAR(36) NOT NULL,
    `vendor_id` CHAR(36) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `logo_url` VARCHAR(512) NULL,
    `banner_url` VARCHAR(512) NULL,
    `contact_email` VARCHAR(254) NULL,
    `contact_phone` VARCHAR(32) NULL,
    `address` VARCHAR(500) NULL,
    `status` ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `published_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `shops_slug_key`(`slug`),
    INDEX `shops_vendor_id_status_id_idx`(`vendor_id`, `status`, `id`),
    INDEX `shops_status_published_at_id_idx`(`status`, `published_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vendor_audit_events` (
    `id` CHAR(36) NOT NULL,
    `actor_id` CHAR(36) NOT NULL,
    `vendor_id` CHAR(36) NULL,
    `application_id` CHAR(36) NULL,
    `resource_type` VARCHAR(40) NOT NULL,
    `resource_id` CHAR(36) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `previous_status` VARCHAR(40) NULL,
    `next_status` VARCHAR(40) NULL,
    `remarks` VARCHAR(500) NULL,
    `request_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vendor_audit_events_vendor_id_created_at_id_idx`(`vendor_id`, `created_at`, `id`),
    INDEX `vendor_audit_events_application_id_created_at_id_idx`(`application_id`, `created_at`, `id`),
    INDEX `vendor_audit_events_resource_type_resource_id_created_at_id_idx`(`resource_type`, `resource_id`, `created_at`, `id`),
    INDEX `vendor_audit_events_actor_id_created_at_idx`(`actor_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `vendor_applications` ADD CONSTRAINT `vendor_applications_applicant_id_fkey` FOREIGN KEY (`applicant_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `vendor_applications`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_roles` ADD CONSTRAINT `vendor_roles_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_role_permissions` ADD CONSTRAINT `vendor_role_permissions_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `vendor_roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_role_permissions` ADD CONSTRAINT `vendor_role_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_memberships` ADD CONSTRAINT `vendor_memberships_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_memberships` ADD CONSTRAINT `vendor_memberships_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_memberships` ADD CONSTRAINT `vendor_memberships_vendor_id_role_id_fkey` FOREIGN KEY (`vendor_id`, `role_id`) REFERENCES `vendor_roles`(`vendor_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_staff_invitations` ADD CONSTRAINT `vendor_staff_invitations_vendor_id_role_id_fkey` FOREIGN KEY (`vendor_id`, `role_id`) REFERENCES `vendor_roles`(`vendor_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_staff_invitations` ADD CONSTRAINT `vendor_staff_invitations_inviter_id_fkey` FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_document_rules` ADD CONSTRAINT `vendor_document_rules_type_code_fkey` FOREIGN KEY (`type_code`) REFERENCES `vendor_document_types`(`code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_documents` ADD CONSTRAINT `vendor_documents_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `vendor_applications`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_documents` ADD CONSTRAINT `vendor_documents_type_code_fkey` FOREIGN KEY (`type_code`) REFERENCES `vendor_document_types`(`code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_documents` ADD CONSTRAINT `vendor_documents_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shops` ADD CONSTRAINT `shops_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_audit_events` ADD CONSTRAINT `vendor_audit_events_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vendor_audit_events` ADD CONSTRAINT `vendor_audit_events_vendor_id_fkey` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `vendor_audit_events` ADD CONSTRAINT `vendor_audit_events_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `vendor_applications`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Enforce application exclusivity independently of status update callers.
ALTER TABLE `vendor_applications`
  ADD CONSTRAINT `vendor_application_active_slot`
  CHECK (
    (status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED')
      AND active_applicant_id IS NOT NULL AND active_applicant_id = applicant_id)
    OR
    (status IN ('APPROVED', 'REJECTED', 'WITHDRAWN') AND active_applicant_id IS NULL)
  );

-- Each event belongs to a business case, including pre-approval events.
ALTER TABLE `vendor_audit_events`
  ADD CONSTRAINT `vendor_event_scope`
  CHECK (vendor_id IS NOT NULL OR application_id IS NOT NULL);
