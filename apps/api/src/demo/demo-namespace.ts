export const DEMO_EMAIL_DOMAIN = 'sosyospark.local';
export const DEMO_MEMBER_EMAIL = 'demo.member@sosyospark.local';
export const DEMO_SEED_OPERATOR_EMAIL = 'demo.seedop@sosyospark.local';
export const DEMO_BUSINESS_EMAIL = 'demo.business@sosyospark.local';
export const DEMO_INSTITUTION_EMAIL = 'demo.institution@sosyospark.local';
export const DEMO_PASSWORD = 'DemoMember12';
export const DEMO_BUSINESS_PASSWORD = 'DemoBusiness123!';
export const DEMO_INSTITUTION_PASSWORD = 'DemoInstitution123!';
export const DEMO_USERNAME_PREFIX = 'demo.';

const DEMO_EMAIL_SUFFIX = `.demo@${DEMO_EMAIL_DOMAIN}`;

export const DEMO_OPERATOR_EMAILS = [DEMO_BUSINESS_EMAIL, DEMO_INSTITUTION_EMAIL] as const;

export function demoCharacterEmail(localPart: string): string {
  return `${localPart}.demo@${DEMO_EMAIL_DOMAIN}`;
}

export function demoUsername(localPart: string): string {
  return `${DEMO_USERNAME_PREFIX}${localPart}`;
}

export function isDemoEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return (
    normalized === DEMO_MEMBER_EMAIL ||
    normalized === DEMO_SEED_OPERATOR_EMAIL ||
    normalized === DEMO_BUSINESS_EMAIL ||
    normalized === DEMO_INSTITUTION_EMAIL ||
    normalized.endsWith(DEMO_EMAIL_SUFFIX)
  );
}

export function isDemoUsername(username: string): boolean {
  return username.trim().toLowerCase().startsWith(DEMO_USERNAME_PREFIX);
}

export const DEMO_USER_MATCH_SQL = `
  u.normalized_email = ${sqlLiteral(DEMO_MEMBER_EMAIL)}
  OR u.normalized_email = ${sqlLiteral(DEMO_SEED_OPERATOR_EMAIL)}
  OR u.normalized_email = ${sqlLiteral(DEMO_BUSINESS_EMAIL)}
  OR u.normalized_email = ${sqlLiteral(DEMO_INSTITUTION_EMAIL)}
  OR u.normalized_email LIKE ${sqlLiteral(`%.demo@${DEMO_EMAIL_DOMAIN}`)}
`;

function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}
