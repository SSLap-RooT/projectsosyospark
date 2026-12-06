import { HttpException } from '@nestjs/common';
import { editorialAiDiagnosticSchema, type EditorialAiDiagnostic } from '@sosyospark/contracts';

export function editorialError(
  code: string,
  status = 422,
  diagnostic?: Omit<EditorialAiDiagnostic, 'code'>,
) {
  return new HttpException({ code, ...diagnostic }, status);
}

export function editorialDiagnostic(error: unknown, fallbackStage: EditorialAiDiagnostic['stage']) {
  if (!(error instanceof HttpException)) return undefined;
  const payload = error.getResponse();
  if (typeof payload !== 'object') return undefined;
  const result = editorialAiDiagnosticSchema.safeParse({ stage: fallbackStage, ...payload });
  return result.success ? result.data : undefined;
}

export function editorialProviderAuthCode(body: Buffer, fallback: string) {
  const text = body.toString('utf8');
  if (
    /upstream_auth_error|\boauth\b|token.{0,30}(?:invalid|revoked|expired)|(?:invalid|revoked|expired).{0,30}refresh.token|upstream.{0,40}401|no active credentials/i.test(
      text,
    )
  )
    return 'EDITORIAL_PROVIDER_ACCOUNT_AUTH';
  if (
    /invalid_api_key|missing_api_key|\bauth_00[12]\b|api.key.{0,18}(?:invalid|revoked)|(?:invalid|missing) api key/i.test(
      text,
    )
  )
    return 'EDITORIAL_PROVIDER_KEY';
  if (
    /api_key_scope_blocked|model_not_allowed|access to this model|not authorized to access|scope.{0,20}(?:blocked|denied)|forbidden_model/i.test(
      text,
    )
  )
    return 'EDITORIAL_PROVIDER_ACCESS';
  return fallback;
}
