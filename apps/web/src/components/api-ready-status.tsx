'use client';

import { useEffect, useState } from 'react';
import type { HealthReadyResponse } from '@sosyospark/contracts';
import { healthReadyResponseSchema } from '@sosyospark/contracts';

type ReadyState =
  | { status: 'pending' }
  | { status: 'ok'; checks: HealthReadyResponse['checks'] }
  | { status: 'bad'; message: string };

function statusClass(status: ReadyState['status']): string {
  if (status === 'ok') return 'status-ok';
  if (status === 'bad') return 'status-bad';
  return 'status-pending';
}

function statusLabel(status: ReadyState['status']): string {
  if (status === 'ok') return 'Hazır';
  if (status === 'bad') return 'Hazır değil';
  return 'Kontrol ediliyor';
}

export function ApiReadyStatus() {
  const [state, setState] = useState<ReadyState>({ status: 'pending' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch('/api/v1/health/ready', {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        const json: unknown = await response.json();
        const parsed = healthReadyResponseSchema.safeParse(json);

        if (cancelled) {
          return;
        }

        if (!parsed.success) {
          setState({ status: 'bad', message: 'Geçersiz readiness cevabı' });
          return;
        }

        if (!response.ok || parsed.data.status !== 'ready') {
          setState({ status: 'bad', message: 'API bağımlılıkları hazır değil' });
          return;
        }

        setState({ status: 'ok', checks: parsed.data.checks });
      } catch {
        if (!cancelled) {
          setState({ status: 'bad', message: 'API readiness alınamadı' });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <li className="row">
        <span className="label">API readiness</span>
        <span className={statusClass(state.status)}>{statusLabel(state.status)}</span>
      </li>
      {state.status === 'bad' ? (
        <li className="row">
          <span className="label">API ayrıntı</span>
          <span className="value">{state.message}</span>
        </li>
      ) : null}
      {state.status === 'ok'
        ? state.checks.map((check) => (
            <li className="row" key={check.name}>
              <span className="label">{check.name}</span>
              <span className={check.status === 'up' ? 'status-ok' : 'status-bad'}>
                {check.status === 'up' ? 'up' : 'down'}
              </span>
            </li>
          ))
        : null}
    </>
  );
}
