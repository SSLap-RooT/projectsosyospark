export const DEMO_PRODUCTION_REFUSAL =
  'SOSYOSPARK demo seed/clean is development-only and refused to run.';

export function isProductionRuntime(source: NodeJS.ProcessEnv = process.env): boolean {
  const flags = [
    source.NODE_ENV,
    source.NEXT_PUBLIC_APP_ENV,
    source.APP_ENV,
    source.SOSYOSPARK_ENV,
  ];
  return flags.some((value) => (value ?? '').trim().toLowerCase() === 'production');
}

export function assertDemoSeedAllowed(source: NodeJS.ProcessEnv = process.env): void {
  if (isProductionRuntime(source)) {
    throw new Error(DEMO_PRODUCTION_REFUSAL);
  }
}
