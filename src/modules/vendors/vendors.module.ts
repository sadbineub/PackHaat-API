import { Module } from '@nestjs/common';
import { VendorApplications } from './vendor-applications.js';
import { VendorController } from './vendor.controller.js';

@Module({ controllers: [VendorController], providers: [VendorApplications] })
export class VendorsModule {}
