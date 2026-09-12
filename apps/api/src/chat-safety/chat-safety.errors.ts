import { HttpException, HttpStatus } from '@nestjs/common';
import type { ChatSafetyErrorCode } from '@sosyospark/contracts';

export function chatSafetyError(
  code: ChatSafetyErrorCode,
  status: HttpStatus,
  details?: Record<string, unknown>,
): HttpException {
  return new HttpException({ code, message: code, ...(details ? { details } : {}) }, status);
}

export function chatLinkNotAllowed(): HttpException {
  return chatSafetyError('CHAT_LINK_NOT_ALLOWED', HttpStatus.BAD_REQUEST);
}

export function chatPhoneNotAllowed(): HttpException {
  return chatSafetyError('CHAT_PHONE_NOT_ALLOWED', HttpStatus.BAD_REQUEST);
}

export function chatProfanityNotAllowed(): HttpException {
  return chatSafetyError('CHAT_PROFANITY_NOT_ALLOWED', HttpStatus.BAD_REQUEST);
}

export function chatCooldown(retryAfterSeconds: number): HttpException {
  return chatSafetyError('CHAT_COOLDOWN', HttpStatus.TOO_MANY_REQUESTS, {
    retryAfterSeconds,
  });
}
