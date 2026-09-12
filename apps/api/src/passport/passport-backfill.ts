import type { PassportRepository } from './passport.repository.js';
import type { PassportAchievementService } from './passport-achievement.service.js';

export function parseBackfillOptions(args: string[]) {
  if (
    args.some((arg) => !['--dry-run', '--write'].includes(arg) && !/^--batch-size=\d+$/.test(arg))
  ) {
    throw new Error('Geçersiz seçenek. --dry-run veya --write ve --batch-size=1..500 kullanın.');
  }
  if (args.includes('--write') && args.includes('--dry-run'))
    throw new Error('Çelişen seçenekler.');
  const batchSize = Number(
    args.find((arg) => arg.startsWith('--batch-size='))?.split('=')[1] ?? 100,
  );
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500)
    throw new Error('Geçersiz batch boyutu.');
  return { dryRun: !args.includes('--write'), batchSize };
}

export async function backfillPassport(
  repository: PassportRepository,
  achievements: Pick<PassportAchievementService, 'sync'>,
  options: { dryRun: boolean; batchSize: number },
) {
  if (!Number.isInteger(options.batchSize) || options.batchSize < 1 || options.batchSize > 500) {
    throw new Error('Geçersiz batch boyutu.');
  }
  const scope = await repository.backfillScope();
  let after: string | null = null;
  let scanned = 0;
  let stamps = 0;
  if (scope.upper) {
    while (true) {
      const page = await repository.userPage(after, scope.upper, options.batchSize);
      if (!page.length) break;
      for (const user of page) {
        stamps += (await achievements.sync(user.id, { dryRun: options.dryRun, notify: false }))
          .length;
        scanned++;
      }
      after = page[page.length - 1]!.id;
    }
  }
  return { eligibleUsers: scope.count, scanned, stamps, dryRun: options.dryRun };
}
