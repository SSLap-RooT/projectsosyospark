export type StoredSession = { token: string; cookieName: string };
export type RequestOptions = {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  upload?: { body: Blob; contentType: string; filename: string };
  timeoutMs?: number;
};

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfter: number | undefined;
  constructor(code: string, status: number, retryAfter?: number) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function createApiClient(options: {
  origin: string;
  getSession: () => Promise<StoredSession | null>;
  onUnauthorized: (session: StoredSession) => Promise<void>;
  transport?: typeof fetch;
}) {
  const origin = new URL(options.origin);
  if (
    origin.protocol !== 'https:' ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  ) {
    throw new Error('API origin must be a public HTTPS origin');
  }
  const transport = options.transport ?? fetch;
  return async function request<T>(
    path: string,
    request: RequestOptions = {},
    parse?: (data: unknown) => T,
  ): Promise<T> {
    const url = new URL(path, origin);
    if (
      !path.startsWith('/api/v1/') ||
      url.origin !== origin.origin ||
      !url.pathname.startsWith('/api/v1/')
    )
      throw new Error('Invalid API path');
    const session = await options.getSession();
    const headers: Record<string, string> = { Accept: 'application/json', Origin: origin.origin };
    if (url.pathname.startsWith('/api/v1/mobile/map') || url.pathname.endsWith('/gps-attendance'))
      headers['X-SosyoSpark-Native'] = '1';
    if (session) {
      if (
        !/^(?:__Host-)?sosyospark_session$/.test(session.cookieName) ||
        /[\r\n;]/.test(session.token)
      )
        throw new Error('Invalid stored session');
      headers.Cookie = `${session.cookieName}=${session.token}`;
    }
    if (request.body !== undefined && request.upload) throw new Error('Ambiguous upload body');
    if (request.upload) {
      if (
        !/^(?:image\/(?:jpeg|png|webp)|video\/(?:mp4|webm)|application\/pdf)$/.test(
          request.upload.contentType,
        ) ||
        !request.upload.filename ||
        /[\r\n]/.test(request.upload.filename) ||
        request.upload.filename.length > 250
      )
        throw new Error('Invalid upload metadata');
      headers['Content-Type'] = request.upload.contentType;
      headers['X-Upload-Filename'] = encodeURIComponent(request.upload.filename);
    } else if (request.body !== undefined) headers['Content-Type'] = 'application/json';
    let response: Response;
    const controller = new AbortController();
    const timeout = request.timeoutMs ?? 20_000;
    if (!Number.isFinite(timeout) || timeout < 1000 || timeout > 300_000)
      throw new Error('Invalid request timeout');
    const timer = setTimeout(() => controller.abort(), timeout);
    const abort = () => controller.abort();
    request.signal?.addEventListener('abort', abort, { once: true });
    if (request.signal?.aborted) controller.abort();
    try {
      response = await transport(url.toString(), {
        method: request.method ?? 'GET',
        headers,
        credentials: 'omit',
        redirect: 'error',
        body: request.upload
          ? request.upload.body
          : request.body === undefined
            ? undefined
            : JSON.stringify(request.body),
        signal: controller.signal,
      });
    } catch {
      throw new ApiError('NETWORK_UNAVAILABLE', 0);
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', abort);
    }
    if (!response.ok) {
      if (response.status === 401 && session) await options.onUnauthorized(session);
      if (response.status === 404 && url.pathname === '/api/v1/mobile/login') {
        throw new ApiError('MOBILE_API_UNAVAILABLE', response.status);
      }
      const error = (await response.json().catch(() => ({}))) as {
        code?: unknown;
        fieldErrors?: { retryAfter?: string[]; mapLocation?: unknown };
      };
      if (
        url.pathname === '/api/v1/auth/register/business' &&
        Array.isArray(error.fieldErrors?.mapLocation) &&
        error.fieldErrors.mapLocation.includes('MAP_DISTRICT')
      )
        throw new ApiError('MAP_DISTRICT', response.status);
      throw new ApiError(
        typeof error.code === 'string' ? error.code : 'REQUEST_FAILED',
        response.status,
        Number(error.fieldErrors?.retryAfter?.[0]) || undefined,
      );
    }
    const json: unknown = response.status === 204 ? null : await response.json();
    return parse ? parse(json) : (json as T);
  };
}

export const errorMessage = (error: unknown): string => {
  if (!(error instanceof ApiError)) {
    if (
      error &&
      typeof error === 'object' &&
      'status' in error &&
      typeof error.status === 'number'
    ) {
      const code =
        'code' in error && typeof error.code === 'string' ? error.code : 'REQUEST_FAILED';
      return errorMessage(new ApiError(code, error.status));
    }
    return 'İşlem tamamlanamadı. Lütfen tekrar dene.';
  }
  if (error.code === 'MAP_DISTRICT')
    return 'Koordinatlar işletmenin kayıtlı olduğu il ve ilçe sınırlarında olmalı.';
  if (error.code === 'MOBILE_API_UNAVAILABLE')
    return 'Mobil giriş hizmeti şu anda kullanılamıyor. Lütfen daha sonra tekrar dene.';
  if (error.code === 'GPS_COORDINATES')
    return 'Koordinatları enlem, boylam şeklinde gir. Örnek 40.651099, 35.816299.';
  if (error.code === 'GPS_DIRECT_VENUE_REQUIRED')
    return 'GPS için Mekânı belirle seçeneğini kullan.';
  if (error.code === 'GPS_PERMISSION') return 'Seçtiğin doğrulama için konum izni gerekli.';
  if (error.code === 'EVENT_GPS_REQUIRED')
    return 'Önce GPS doğrulamasını tamamla ve ardından etkinlik QR kodunu okut.';
  if (error.code === 'EVENT_GPS_LOCKED')
    return 'Doğrulama süresi başladığı için konum ayarları değiştirilemez.';
  if (error.code === 'EVENT_GPS_INACTIVE')
    return 'Etkinliği yenile. GPS için kesin kaydın olmalı ve doğrulama süresi başlamış olmalı.';
  if (error.code === 'INVALID_CREDENTIALS') return 'E-posta veya şifre hatalı.';
  if (error.code === 'EMAIL_NOT_VERIFIED') return 'Önce e-posta adresini doğrula.';
  if (error.status === 401) return 'Oturumun sona erdi. Lütfen yeniden giriş yap.';
  if (error.status === 429 && error.retryAfter && error.retryAfter > 0 && error.retryAfter <= 3600)
    return `Çok sayıda hatalı giriş yapıldı. ${Math.ceil(error.retryAfter / 60)} dakika sonra tekrar dene.`;
  if (error.status === 429) return 'Çok sık işlem yaptın. Biraz sonra tekrar dene.';
  if (error.status === 0) return 'Bağlantı kurulamadı. İnternet bağlantını kontrol et.';
  if (error.status === 403)
    return 'Bu işlem için yetkin veya gerekli katılım koşulları bulunmuyor.';
  if (error.status >= 500) return 'Hizmete şu anda ulaşılamıyor. Lütfen daha sonra tekrar dene.';
  return 'İşlem tamamlanamadı. Lütfen tekrar dene.';
};
