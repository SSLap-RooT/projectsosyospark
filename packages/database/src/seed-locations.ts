import { eq } from 'drizzle-orm';
import type { DatabaseClient } from './client.js';
import { districts, provinces } from './schema.js';
import { LOCATION_SEED_VERSION, TURKIYE_LOCATION_SEED } from './location-seed.js';
import { slugifyLocationName } from './slug.js';

export interface SeedLocationsResult {
  readonly version: string;
  readonly provinces: number;
  readonly districts: number;
}

export async function seedTurkiyeLocations(db: DatabaseClient): Promise<SeedLocationsResult> {
  let provinceCount = 0;
  let districtCount = 0;

  await db.db.transaction(async (tx) => {
    for (const province of TURKIYE_LOCATION_SEED) {
      const provinceSlug = slugifyLocationName(province.name);
      const [provinceRow] = await tx
        .insert(provinces)
        .values({
          code: province.code,
          name: province.name,
          slug: provinceSlug,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: provinces.code,
          set: {
            name: province.name,
            slug: provinceSlug,
            updatedAt: new Date(),
          },
        })
        .returning({ id: provinces.id });

      if (!provinceRow) {
        throw new Error(`Failed to seed province ${province.code}`);
      }

      provinceCount += 1;

      for (const district of province.districts) {
        const districtSlug = slugifyLocationName(district.name);
        await tx
          .insert(districts)
          .values({
            provinceId: provinceRow.id,
            code: district.code,
            name: district.name,
            slug: districtSlug,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: districts.code,
            set: {
              provinceId: provinceRow.id,
              name: district.name,
              slug: districtSlug,
              updatedAt: new Date(),
            },
          });

        districtCount += 1;
      }
    }
  });

  return {
    version: LOCATION_SEED_VERSION,
    provinces: provinceCount,
    districts: districtCount,
  };
}

export async function countSeededLocations(db: DatabaseClient): Promise<{
  readonly provinces: number;
  readonly districts: number;
}> {
  const [provinceRows, districtRows] = await Promise.all([
    db.db.select({ id: provinces.id }).from(provinces),
    db.db.select({ id: districts.id }).from(districts),
  ]);
  return { provinces: provinceRows.length, districts: districtRows.length };
}

export async function findSeededProvinceId(
  db: DatabaseClient,
  code: number,
): Promise<string | null> {
  const rows = await db.db
    .select({ id: provinces.id })
    .from(provinces)
    .where(eq(provinces.code, code))
    .limit(1);
  return rows[0]?.id ?? null;
}
