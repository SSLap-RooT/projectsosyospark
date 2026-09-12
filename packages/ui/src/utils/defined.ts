type Defined<T> = {
  [K in keyof T as T[K] extends undefined ? never : undefined extends T[K] ? K : K]?: Exclude<
    T[K],
    undefined
  >;
} & {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

/** Drop keys whose value is `undefined` (exactOptionalPropertyTypes-safe spreads). */
export function omitUndefined<T extends Record<string, unknown>>(obj: T): Defined<T> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as Defined<T>;
}
