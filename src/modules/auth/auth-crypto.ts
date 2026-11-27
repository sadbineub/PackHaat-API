import { randomBytes, createHash } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SignJWT, jwtVerify } from 'jose';
import { AUTH_SETTINGS, type AuthSettings } from './auth-settings.js';

const issuer = 'packhaat-api';
const audience = 'packhaat-api:access';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function hashPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export function matchesPassword(
  encoded: string,
  password: string,
): Promise<boolean> {
  return verify(encoded, password);
}

export function digestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class AccessTokens {
  constructor(@Inject(AUTH_SETTINGS) private readonly settings: AuthSettings) {}

  requireKey(): Uint8Array {
    if (!this.settings.secret) throw new ServiceUnavailableException();
    return this.settings.secret;
  }

  issue(userId: string, sessionId: string): Promise<string> {
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${this.settings.accessSeconds}s`)
      .sign(this.requireKey());
  }

  async read(token: string): Promise<{ userId: string; sessionId: string }> {
    const { payload } = await jwtVerify(token, this.requireKey(), {
      algorithms: ['HS256'],
      issuer,
      audience,
      typ: 'at+jwt',
      requiredClaims: ['sub', 'sid', 'iat', 'exp'],
      maxTokenAge: this.settings.accessSeconds,
    });
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      !uuid.test(payload.sub) ||
      !uuid.test(payload.sid)
    ) {
      throw new Error('Invalid access token claims.');
    }
    return { userId: payload.sub, sessionId: payload.sid };
  }
}
