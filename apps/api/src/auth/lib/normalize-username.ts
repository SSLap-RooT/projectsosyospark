export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function isUsernameFormatValid(username: string): boolean {
  return (
    /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9])?$/.test(username) &&
    username.length >= 3 &&
    username.length <= 32
  );
}
