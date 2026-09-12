import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient, seedTurkiyeLocations } from '../src/index.js';

const env = loadDatabaseEnv();
const db = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 1 });

try {
  const result = await seedTurkiyeLocations(db);
  console.log(
    `Location seed ${result.version}: ${result.provinces} provinces, ${result.districts} districts`,
  );
} finally {
  await db.close();
}
