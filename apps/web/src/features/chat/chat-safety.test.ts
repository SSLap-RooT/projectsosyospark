import { afterEach, describe, expect, it } from 'vitest';
import {
  clientChatCooldownRemaining,
  resetClientChatCooldown,
  startClientChatCooldown,
} from './chat-safety';

describe('client chat cooldown', () => {
  afterEach(() => {
    resetClientChatCooldown();
  });

  it('starts at zero and counts down after a successful send clock', () => {
    expect(clientChatCooldownRemaining()).toBe(0);
    startClientChatCooldown(5);
    expect(clientChatCooldownRemaining()).toBeGreaterThanOrEqual(4);
    expect(clientChatCooldownRemaining()).toBeLessThanOrEqual(5);
  });
});
