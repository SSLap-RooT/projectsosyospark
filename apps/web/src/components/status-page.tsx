import type { ReactNode } from 'react';

export interface StatusPageProps {
  appEnv: string;
  webStatus: 'ok' | 'bad' | 'pending';
  children?: ReactNode;
}

function statusLabel(state: StatusPageProps['webStatus']): string {
  if (state === 'ok') return 'Hazır';
  if (state === 'bad') return 'Hazır değil';
  return 'Kontrol ediliyor';
}

function statusClass(state: StatusPageProps['webStatus']): string {
  if (state === 'ok') return 'status-ok';
  if (state === 'bad') return 'status-bad';
  return 'status-pending';
}

export function StatusPage({ appEnv, webStatus, children }: StatusPageProps) {
  return (
    <main>
      <h1>SosyoSpark</h1>
      <p className="lead">Geliştirme altyapısı hazır</p>

      <section className="panel" aria-labelledby="infra-status-heading">
        <h2 id="infra-status-heading" className="ss-visually-hidden">
          Altyapı durumu
        </h2>
        <ul className="list">
          <li className="row">
            <span className="label">Web servisi</span>
            <span className={statusClass(webStatus)}>{statusLabel(webStatus)}</span>
          </li>
          {children}
          <li className="row">
            <span className="label">Ortam</span>
            <span className="value">{appEnv}</span>
          </li>
        </ul>
      </section>
    </main>
  );
}
