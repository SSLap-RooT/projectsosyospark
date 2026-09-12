/**
 * Returns true when the person born on `birthDate` (YYYY-MM-DD) is at least `minAge`
 * on `asOf` (defaults to now, UTC calendar date).
 */
export function isAtLeastAge(birthDate: string, minAge = 18, asOf: Date = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return false;
  }

  const asOfUtc = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));

  let age = asOfUtc.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = asOfUtc.getUTCMonth() - birth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && asOfUtc.getUTCDate() < birth.getUTCDate())) {
    age -= 1;
  }

  return age >= minAge;
}
