import { describe, expect, it } from 'vitest';
import { DEMO_PRODUCTION_REFUSAL, assertDemoSeedAllowed, isProductionRuntime } from './demo-env.js';
import { demoCharacterEmail, demoUsername, isDemoEmail, isDemoUsername } from './demo-namespace.js';

describe('demo seed safety', () => {
  it('fails closed when any environment flag is production', () => {
    expect(isProductionRuntime({ NODE_ENV: 'production' })).toBe(true);
    expect(isProductionRuntime({ NEXT_PUBLIC_APP_ENV: 'production' })).toBe(true);
    expect(isProductionRuntime({ APP_ENV: 'PRODUCTION' })).toBe(true);
    expect(isProductionRuntime({ NODE_ENV: 'development' })).toBe(false);
    expect(() => assertDemoSeedAllowed({ NODE_ENV: 'production' })).toThrow(
      DEMO_PRODUCTION_REFUSAL,
    );
  });

  it('identifies only the demo email and username namespace', () => {
    expect(isDemoEmail(demoCharacterEmail('elif'))).toBe(true);
    expect(isDemoEmail('demo.member@sosyospark.local')).toBe(true);
    expect(isDemoEmail('demo.business@sosyospark.local')).toBe(true);
    expect(isDemoEmail('demo.institution@sosyospark.local')).toBe(true);
    expect(isDemoEmail('member@example.com')).toBe(false);
    expect(isDemoEmail('business@sosyospark.local')).toBe(false);
    expect(isDemoUsername(demoUsername('mert'))).toBe(true);
    expect(isDemoUsername('elif')).toBe(false);
  });
});
