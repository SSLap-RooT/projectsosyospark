import { HttpException } from '@nestjs/common';
import { editorialAiDiagnosticSchema, type EditorialAiDiagnostic } from '@sosyospark/contracts';

export function editorialError(
  code: string,
  status = 422,
  diagnostic?: Omit<EditorialAiDiagnostic, 'code'>,
) {
  return new HttpException(
    { code, ...diagnostic, ...(diagnostic ? { details: diagnostic } : {}) },
    status,
  );
}

export function editorialDiagnostic(error: unknown, fallbackStage: EditorialAiDiagnostic['stage']) {
  if (!(error instanceof HttpException)) return undefined;
  const payload = error.getResponse();
  if (typeof payload !== 'object') return undefined;
  const result = editorialAiDiagnosticSchema.safeParse({ stage: fallbackStage, ...payload });
  return result.success ? result.data : undefined;
}
