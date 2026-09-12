const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(value: string): boolean {
  return value.length > 0 && value.length <= 64 && SLUG_RE.test(value);
}

export function parseDistrictParams(raw: {
  province: string;
  district: string;
}): { province: string; district: string } | null {
  const province = raw.province.trim().toLowerCase();
  const district = raw.district.trim().toLowerCase();
  if (!isValidSlug(province) || !isValidSlug(district)) {
    return null;
  }
  return { province, district };
}
