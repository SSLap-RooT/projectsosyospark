'use client';

import { useEffect, useState } from 'react';
import { StatusDot } from '@sosyospark/ui';
import type { Messages } from '../locale';
import { fetchReadyState, type ReadyUiState } from './fetch-ready';

export interface InfraStatusProps {
  messages: Pick<Messages, 'infraStatusTitle' | 'infraLoading' | 'infraReady' | 'infraUnavailable'>;
}

function toneFor(state: ReadyUiState): 'pending' | 'success' | 'warning' {
  if (state === 'ready') return 'success';
  if (state === 'unavailable') return 'warning';
  return 'pending';
}

function labelFor(state: ReadyUiState, messages: InfraStatusProps['messages']): string {
  if (state === 'ready') return messages.infraReady;
  if (state === 'unavailable') return messages.infraUnavailable;
  return messages.infraLoading;
}

export function InfraStatus({ messages }: InfraStatusProps) {
  const [state, setState] = useState<ReadyUiState>('loading');

  useEffect(() => {
    let cancelled = false;

    void fetchReadyState().then((next) => {
      if (!cancelled) {
        setState(next);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="infra-status-heading" className="shell-infra">
      <h2 id="infra-status-heading" className="shell-aside__heading">
        {messages.infraStatusTitle}
      </h2>
      <StatusDot
        tone={toneFor(state)}
        label={labelFor(state, messages)}
        data-testid="infra-status"
        data-state={state}
      />
    </section>
  );
}
