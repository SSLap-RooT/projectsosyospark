export function captchaTokenFromCallback(value: string, expectedState: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'sosyospark:' ||
      url.hostname !== 'captcha' ||
      (url.pathname !== '' && url.pathname !== '/') ||
      url.hash ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    if (
      url.searchParams.getAll('state').length !== 1 ||
      url.searchParams.getAll('token').length !== 1 ||
      url.searchParams.get('state') !== expectedState
    )
      return null;
    const token = url.searchParams.get('token');
    return token && token.length <= 4096 && !/\s/.test(token) ? token : null;
  } catch {
    return null;
  }
}
