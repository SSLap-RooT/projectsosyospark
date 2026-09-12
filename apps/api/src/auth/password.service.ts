import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { hash, verify } from '@node-rs/argon2';
import { API_ENV } from '../tokens.js';

@Injectable()
export class PasswordService {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  async hashPassword(password: string): Promise<string> {
    return hash(password, {
      memoryCost: this.env.PASSWORD_ARGON2_MEMORY_KIB,
      timeCost: this.env.PASSWORD_ARGON2_TIME_COST,
      parallelism: this.env.PASSWORD_ARGON2_PARALLELISM,
      algorithm: 2, // Argon2id
    });
  }

  async verifyPassword(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }
}
