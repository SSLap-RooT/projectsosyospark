import {
  apiErrorResponseSchema,
  authSuccessResponseSchema,
  districtsResponseSchema,
  emailVerificationRequestSchema,
  forgotPasswordResponseSchema,
  locationChangeRequestResponseSchema,
  passwordChangeCodeResponseSchema,
  pendingLocationChangeRequestResponseSchema,
  profileLocationResponseSchema,
  provincesResponseSchema,
  registrationPendingResponseSchema,
  resendEmailVerificationRequestSchema,
  saveLocationResponseSchema,
  sessionUserSchema,
  type AuthSuccessResponse,
  type ChangePasswordRequest,
  type DistrictsResponse,
  type ForgotPasswordRequest,
  type ForgotPasswordResponse,
  type LoginRequest,
  type LocationChangeRequestResponse,
  type LocationSelectionRequest,
  type PasswordChangeCodeResponse,
  type PendingLocationChangeRequestResponse,
  type ProfileLocationResponse,
  type ProvincesResponse,
  type RegisterBusinessRequest,
  type RegisterInstitutionRequest,
  type RegisterRequest,
  type RegistrationPendingResponse,
  type ResendEmailVerificationRequest,
  type ResetPasswordRequest,
  type SaveLocationResponse,
  type SessionUser,
  type UpdateProfileRequest,
} from '@sosyospark/contracts';
import { clearClientSession, primeClientSession } from './client-session';

export class AuthApiError extends Error {
  readonly code: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;
  readonly status: number;

  constructor(options: {
    code: string;
    message: string;
    status: number;
    fieldErrors?: Record<string, string[]>;
    details?: Record<string, unknown>;
    requestId?: string;
  }) {
    super(options.message);
    this.name = 'AuthApiError';
    this.code = options.code;
    this.status = options.status;
    if (options.fieldErrors) {
      this.fieldErrors = options.fieldErrors;
    }
    if (options.details) {
      this.details = options.details;
    }
    if (options.requestId) {
      this.requestId = options.requestId;
    }
  }
}

async function parseError(response: Response): Promise<AuthApiError> {
  let code = 'UNKNOWN';
  let message = 'Request failed';
  let fieldErrors: Record<string, string[]> | undefined;
  let details: Record<string, unknown> | undefined;
  let requestId: string | undefined;

  try {
    const json: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(json);
    if (parsed.success) {
      code = parsed.data.code;
      message = parsed.data.message;
      fieldErrors = parsed.data.fieldErrors;
      details = parsed.data.details;
      requestId = parsed.data.requestId;
    }
  } catch {
    // keep defaults
  }

  return new AuthApiError({
    code,
    message,
    status: response.status,
    ...(fieldErrors ? { fieldErrors } : {}),
    ...(details ? { details } : {}),
    ...(requestId ? { requestId } : {}),
  });
}

async function getJson<T>(path: string, parse: (json: unknown) => T): Promise<T> {
  const response = await fetch(path, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const json: unknown = await response.json();
  return parse(json);
}

async function postJson<T>(path: string, body: unknown, parse: (json: unknown) => T): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const json: unknown = await response.json();
  return parse(json);
}

async function patchJson<T>(path: string, body: unknown, parse: (json: unknown) => T): Promise<T> {
  const response = await fetch(path, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const json: unknown = await response.json();
  return parse(json);
}

function parseAuthSuccess(json: unknown): AuthSuccessResponse {
  return authSuccessResponseSchema.parse(json);
}

export async function register(input: RegisterRequest): Promise<RegistrationPendingResponse> {
  return postJson('/api/v1/auth/register', input, (json) =>
    registrationPendingResponseSchema.parse(json),
  );
}

export async function registerBusiness(
  input: RegisterBusinessRequest,
): Promise<RegistrationPendingResponse> {
  return postJson('/api/v1/auth/register/business', input, (json) =>
    registrationPendingResponseSchema.parse(json),
  );
}

export async function registerInstitution(
  input: RegisterInstitutionRequest,
): Promise<RegistrationPendingResponse> {
  return postJson('/api/v1/auth/register/institution', input, (json) =>
    registrationPendingResponseSchema.parse(json),
  );
}

export async function login(input: LoginRequest): Promise<AuthSuccessResponse> {
  const result = await postJson('/api/v1/auth/login', input, parseAuthSuccess);
  clearClientSession();
  primeClientSession(result.user);
  return result;
}

export async function logout(): Promise<void> {
  const response = await fetch('/api/v1/auth/logout', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  clearClientSession();

  if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_USER_CACHE' });
  }
}

export async function updateProfile(input: UpdateProfileRequest): Promise<SessionUser> {
  const user = await patchJson('/api/v1/profile/me', input, (json) => {
    const record = json as { user?: SessionUser };
    if (!record.user) {
      throw new AuthApiError({
        code: 'UNKNOWN',
        message: 'Invalid profile response',
        status: 500,
      });
    }
    return record.user;
  });
  primeClientSession(user);
  return user;
}

export async function uploadAvatar(file: File): Promise<SessionUser> {
  const response = await fetch('/api/v1/profile/avatar', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const record = (await response.json()) as { user?: unknown };
  const user = sessionUserSchema.parse(record.user);
  primeClientSession(user);
  return user;
}

export async function uploadCover(file: File): Promise<SessionUser> {
  const response = await fetch('/api/v1/profile/cover', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const record = (await response.json()) as { user?: unknown };
  const user = sessionUserSchema.parse(record.user);
  primeClientSession(user);
  return user;
}

export async function changePassword(input: ChangePasswordRequest): Promise<void> {
  await postJson('/api/v1/auth/change-password', input, () => undefined);
}

export async function requestPasswordChangeCode(): Promise<PasswordChangeCodeResponse> {
  return postJson('/api/v1/auth/password/change-code', {}, (json) =>
    passwordChangeCodeResponseSchema.parse(json),
  );
}

export async function verifyEmail(token: string): Promise<void> {
  const body = emailVerificationRequestSchema.parse({ token });
  await postJson('/api/v1/auth/email/verify', body, () => undefined);
}

export async function resendEmailVerification(
  input: ResendEmailVerificationRequest,
): Promise<ForgotPasswordResponse> {
  const body = resendEmailVerificationRequestSchema.parse(input);
  return postJson('/api/v1/auth/email/verification/resend', body, (json) =>
    forgotPasswordResponseSchema.parse(json),
  );
}

export async function requestPasswordReset(
  input: ForgotPasswordRequest,
): Promise<ForgotPasswordResponse> {
  return postJson('/api/v1/auth/password/forgot', input, (json) =>
    forgotPasswordResponseSchema.parse(json),
  );
}

export async function resetPassword(input: ResetPasswordRequest): Promise<void> {
  await postJson('/api/v1/auth/password/reset', input, () => undefined);
}

export async function listProvinces(): Promise<ProvincesResponse> {
  return getJson('/api/v1/locations/provinces', (json) => provincesResponseSchema.parse(json));
}

export async function listDistricts(provinceId: string): Promise<DistrictsResponse> {
  return getJson(`/api/v1/locations/provinces/${provinceId}/districts`, (json) =>
    districtsResponseSchema.parse(json),
  );
}

export async function getProfileLocation(): Promise<ProfileLocationResponse> {
  return getJson('/api/v1/profile/location', (json) => profileLocationResponseSchema.parse(json));
}

export async function selectInitialLocation(
  input: LocationSelectionRequest,
): Promise<SaveLocationResponse> {
  return postJson('/api/v1/profile/location', input, (json) =>
    saveLocationResponseSchema.parse(json),
  );
}

export async function getPendingLocationChangeRequest(): Promise<PendingLocationChangeRequestResponse> {
  return getJson('/api/v1/profile/location/change-request', (json) =>
    pendingLocationChangeRequestResponseSchema.parse(json),
  );
}

export async function changeLocation(
  input: LocationSelectionRequest,
): Promise<LocationChangeRequestResponse> {
  return patchJson('/api/v1/profile/location', input, (json) =>
    locationChangeRequestResponseSchema.parse(json),
  );
}

export async function cancelLocationChangeRequest(): Promise<LocationChangeRequestResponse> {
  return postJson('/api/v1/profile/location/change-request/cancel', {}, (json) =>
    locationChangeRequestResponseSchema.parse(json),
  );
}
