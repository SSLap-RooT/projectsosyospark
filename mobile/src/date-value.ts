/** PostgreSQL timestamps are not part of Hermes' supported ISO date grammar. */
export function parseDateValue(value: string | Date): Date | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value !== 'string') return null;
  const timestamp =
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/.exec(
      value.trim(),
    );
  let normalized = value;
  if (timestamp) {
    const [, day, time, fraction, zone] = timestamp;
    const offset =
      zone === 'Z'
        ? 'Z'
        : zone!.length === 3
          ? `${zone}:00`
          : zone!.length === 5
            ? `${zone!.slice(0, 3)}:${zone!.slice(3)}`
            : zone;
    normalized = `${day}T${time}.${(fraction ?? '').padEnd(3, '0').slice(0, 3)}${offset}`;
  }
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? date : null;
}
