const SECRET_PATTERNS = [
  /password[=:]\s*\S+/gi,
  /secret[=:]\s*\S+/gi,
  /postgresql:\/\/[^\s]+/gi,
  /redis:\/\/[^\s]+/gi,
  /AKIA[0-9A-Z]{16}/g,
];

export function redactSecrets(input: string): string {
  return SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, '[REDACTED]'), input);
}
