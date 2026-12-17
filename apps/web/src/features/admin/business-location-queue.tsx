'use client';
import { useEffect, useState } from 'react';
import { Panel, PanelBody } from '../../components/ui';
import { PointLink } from '../operator/business-location';
import { pendingBusinessLocations, reviewBusinessLocation } from './admin-api';

export function BusinessLocationQueue() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof pendingBusinessLocations>> | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [revision, reload] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  useEffect(() => {
    let disposed = false;
    void pendingBusinessLocations().then(
      (next) => {
        if (!disposed) setRows(next);
      },
      () => {
        if (!disposed) setNotice('Konum talepleri yüklenemedi.');
      },
    );
    return () => {
      disposed = true;
    };
  }, [revision]);
  async function decide(id: string, approve: boolean) {
    if (
      busy ||
      !window.confirm(
        approve
          ? 'Konum talebini onaylıyor musunuz? Bu işlem eski yoğunluk verilerini sıfırlar.'
          : 'Talebi reddetmek istiyor musunuz?',
      )
    )
      return;
    setBusy(true);
    try {
      await reviewBusinessLocation(
        id,
        approve
          ? { decision: 'approved' }
          : { decision: 'rejected', reason: reasons[id]?.trim() ?? '' },
      );
      setNotice(approve ? 'Talep onaylandı.' : 'Talep reddedildi.');
      setRows((prev) => prev?.filter((r) => r.id !== id) ?? null);
    } catch {
      setNotice('İşlem tamamlanamadı. Talebin güncel durumunu kontrol edin.');
    } finally {
      setBusy(false);
      reload((n) => n + 1);
    }
  }
  return (
    <Panel>
      <PanelBody>
        <h3>İşletme konum talepleri {rows ? '· ' + rows.length : ''}</h3>
        {notice ? <p role="status">{notice}</p> : null}
        <button
          className="ss-button ss-button--secondary ss-button--sm"
          type="button"
          disabled={busy}
          onClick={() => {
            setNotice('');
            reload((n) => n + 1);
          }}
        >
          Yenile
        </button>
        <ul className="ss-rows">
          {rows?.map((row) => (
            <li key={row.id} className="ss-form">
              <strong>
                {row.name} · {row.district} / {row.province}
              </strong>
              <div>
                {row.address} · {new Date(row.requestedAt).toLocaleString('tr-TR')}
              </div>
              <div>
                Mevcut konum · {row.current ? <PointLink point={row.current} /> : 'Yayında değil'}
              </div>
              <div>
                Talep · {row.proposed ? <PointLink point={row.proposed} /> : 'Konumu kaldır'}
              </div>
              <label className="ss-label">
                Ret gerekçesi (reddederken zorunlu)
                <input
                  maxLength={400}
                  value={reasons[row.id] ?? ''}
                  onChange={(event) => setReasons({ ...reasons, [row.id]: event.target.value })}
                />
              </label>
              <div className="ss-form__actions">
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={busy}
                  onClick={() => void decide(row.id, true)}
                >
                  Onayla
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy || (reasons[row.id]?.trim().length ?? 0) < 3}
                  onClick={() => void decide(row.id, false)}
                >
                  Reddet
                </button>
              </div>
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}
