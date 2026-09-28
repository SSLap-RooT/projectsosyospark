import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import type { AccountKind } from '@sosyospark/contracts';
import { AuthHttpException } from './auth.errors.js';
import type { AuthenticatedRequest } from './session.guard.js';

@Injectable()
export class MemberAccountGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new AuthHttpException(
        'UNAUTHORIZED',
        HttpStatus.UNAUTHORIZED,
        'Authentication is required',
      );
    }
    if (request.auth.user.accountKind !== 'member') {
      throw new AuthHttpException(
        'ACCOUNT_KIND_FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'This area is only available to member accounts',
      );
    }
    return true;
  }
}

export function assertAccountKind(
  actual: AccountKind | undefined,
  allowed: AccountKind | AccountKind[],
): void {
  const permitted = Array.isArray(allowed) ? allowed : [allowed];
  if (!actual || !permitted.includes(actual)) {
    throw new AuthHttpException(
      'ACCOUNT_KIND_FORBIDDEN',
      HttpStatus.FORBIDDEN,
      'This action is not available for this account type',
    );
  }
}
