import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodError, ZodIssue, ZodTypeAny } from 'zod';

export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodTypeAny) {}

  transform(value: unknown): unknown {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: zodFieldErrors(parsed.error),
      });
    }
    return parsed.data;
  }
}

export function zodFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const field = issue.path.map(String).join('.');
    if (!field) {
      continue;
    }
    const code = issueCode(issue);
    fieldErrors[field] = [...(fieldErrors[field] ?? []), code];
  }

  return fieldErrors;
}

function issueCode(issue: ZodIssue): string {
  if (/^[A-Z0-9_]+$/.test(issue.message)) {
    return issue.message;
  }

  const field = issue.path.map(String).join('.');
  if (field === 'password' || field === 'newPassword') {
    if (issue.code === 'too_small') {
      return 'PASSWORD_TOO_SHORT';
    }
    if (issue.code === 'too_big') {
      return 'PASSWORD_TOO_LONG';
    }
  }

  // Zod 4 ayrım kodlarını yeniden adlandırdı: `received` → `input`,
  // `invalid_string` → `invalid_format` (`format` alanıyla) ve
  // `invalid_literal` → `invalid_value`. Eski kodlara yapılan atıflar
  // derlenmez; aşağıdaki eşleme Zod 4 sözleşmesini izler.
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'REQUIRED' : 'INVALID_TYPE';
    case 'too_small':
      return 'TOO_SMALL';
    case 'too_big':
      return 'TOO_BIG';
    case 'invalid_format':
      return issue.format === 'email' ? 'EMAIL_INVALID' : 'INVALID_STRING';
    case 'invalid_value':
      return 'INVALID_LITERAL';
    default:
      return 'INVALID';
  }
}
