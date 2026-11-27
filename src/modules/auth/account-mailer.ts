import { Injectable } from '@nestjs/common';
import type { AccountTokenPurpose } from '../../generated/prisma/client.js';

export abstract class AccountMailer {
  abstract deliver(message: {
    email: string;
    purpose: AccountTokenPurpose;
    token: string;
    expiresAt: Date;
  }): Promise<void>;
}

@Injectable()
export class UnconfiguredAccountMailer implements AccountMailer {
  async deliver(): Promise<void> {
    // A deployment must bind a provider before enabling customer onboarding.
  }
}
