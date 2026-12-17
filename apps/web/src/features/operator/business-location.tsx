'use client';

import { useEffect, useRef, useState } from 'react';
import {
  mapVenueEditorSchema,
  mapIcons,
  mapIconLabels,
  parseBusinessCoordinates,
  type MapPoint,
  type MapVenueEditor,
  type MapVenueInput,
} from '@sosyospark/contracts';

export type BusinessPoint = MapPoint & { confirmed: true };
const primary = 'ss-button ss-button--primary ss-button--sm';
const secondary = 'ss-button ss-button--secondary ss-button--sm';
const format = (p: MapPoint) => p.latitude + ', ' + p.longitude;
export function PointLink({ point }: { point: MapPoint }) {
  return (
    <a
      href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(format(point))}
      rel="noopener noreferrer"
      target="_blank"
    >
      {format(point)} ↗
    </a>
  );
}
export function CoordinateField({
  onChange,
  disabled = false,
  initial,
}: {
  onChange: (point: BusinessPoint | null) => void;
  disabled?: boolean;
  initial?: MapPoint | null;
}) {
  const help = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(initial ? format(initial) : '');
  const [verified, setVerified] = useState(false);
  const point = parseBusinessCoordinates(text);
  return (
    <div className="ss-form">
      <label className="ss-label">
        Google Haritalar koordinatları
        <input
          type="text"
          value={text}
          autoComplete="off"
          disabled={disabled}
          maxLength={80}
          placeholder="40.651099552001, 35.81629872977837"
          onChange={(e) => {
            setText(e.target.value);
            setVerified(false);
            onChange(null);
          }}
        />
      </label>
      <div className="ss-form__actions">
        <button type="button" className={secondary} onClick={() => help.current?.showModal()}>
          Koordinatı nasıl kopyalarım?
        </button>
        {point ? <PointLink point={point} /> : null}
      </div>
      <dialog
        ref={help}
        aria-label="Google Haritalar koordinatları"
        style={{
          maxWidth: 'min(92vw, 30rem)',
          border: 0,
          borderRadius: 16,
          padding: 24,
          background: 'var(--ss-color-surface-elevated, Canvas)',
          color: 'inherit',
        }}
      >
        <h3>İşletme girişini bulun</h3>
        <ol>
          <li>
            Google Haritalar’da işletmenizin müşterilere açık girişine sağ tıklayın. Üstteki iki
            sayıya tıklayarak kopyalayın.
          </li>
          <li>Telefonda girişe basılı tutarak bir iğne bırakın ve koordinatları kopyalayın.</li>
          <li>
            Enlem ve boylamı birlikte yapıştırın. Örnek olarak{' '}
            <strong>40.651099552001, 35.81629872977837</strong> biçimini kullanın.
          </li>
        </ol>
        <p>Bağlantıdan noktayı kontrol edin. Ev adresi veya özel alan paylaşmayın.</p>
        <button type="button" className={primary} onClick={() => help.current?.close()}>
          Anladım
        </button>
      </dialog>
      {text && !point ? (
        <span role="alert">
          Türkiye sınırlarında bir koordinat girin. Ondalık ayırıcı nokta, iki sayı arasındaki
          ayırıcı virgül olmalıdır.
        </span>
      ) : null}
      <label>
        <input
          type="checkbox"
          disabled={disabled || !point}
          checked={verified}
          onChange={(e) => {
            setVerified(e.target.checked);
            onChange(e.target.checked && point ? { ...point, confirmed: true } : null);
          }}
        />{' '}
        Müşteri girişini doğruluyorum. İşletme etkin olduğunda bu nokta üyelerle paylaşılsın.
        Sonraki değişiklikler yönetici onayı gerektirir.
      </label>
    </div>
  );
}

const path = '/api/v1/business-locations';
export function BusinessLocation({ profile }: { profile: string }) {
  const [value, setValue] = useState<MapVenueEditor | null>(null);
  const [point, setPoint] = useState<BusinessPoint | null>(null);
  const [notice, setNotice] = useState('');
  const [icon, setIcon] = useState<(typeof mapIcons)[number]>('pin');
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    const signal = new AbortController();
    setValue(null);
    setPoint(null);
    void fetch(path + '/' + profile, {
      credentials: 'include',
      cache: 'no-store',
      signal: signal.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const next = mapVenueEditorSchema.parse(await res.json());
        if (!signal.signal.aborted) {
          setValue(next);
          setIcon(next.icon ?? 'pin');
        }
      })
      .catch(() => {
        if (!signal.signal.aborted)
          setNotice('Konum yüklenemedi. İşletmenin ve yetkinizin etkin olduğunu kontrol edin.');
      });
    return () => signal.abort();
  }, [profile, revision]);
  async function save(body: MapVenueInput) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      if (!res.ok && res.status !== 409) {
        setNotice(
          res.status === 400
            ? 'Koordinatlar işletmenin kayıtlı il ve ilçesinde olmalıdır.'
            : 'İşlem tamamlanamadı. Tekrar deneyin.',
        );
        return;
      }
      setNotice(
        res.status === 409
          ? 'Zaten bekleyen bir talep var.'
          : (await res.json()).pending
            ? 'Talep yönetici onayına gönderildi.'
            : 'icon' in body
              ? 'Harita ikonu güncellendi.'
              : 'Konum doğrulandı.',
      );
      reload((n) => n + 1);
    } catch {
      setNotice('Bağlantı kurulamadı. Tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }
  const change = value?.change;
  return (
    <section className="ss-form">
      <h3>İşletme konumu</h3>
      {notice ? <p role="status">{notice}</p> : null}
      {!value ? (
        notice ? (
          <button
            type="button"
            className={secondary}
            onClick={() => {
              setNotice('');
              reload((n) => n + 1);
            }}
          >
            Yenile
          </button>
        ) : (
          <p>Konum yükleniyor…</p>
        )
      ) : (
        <>
          <div className="ss-form__actions">
            <label>
              Harita ikonu seç
              <select
                style={{ minHeight: 44 }}
                value={icon}
                disabled={busy}
                onChange={(e) => setIcon(e.target.value as typeof icon)}
              >
                {mapIcons.map((k) => (
                  <option key={k} value={k}>
                    {mapIconLabels[k]}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={secondary}
              type="button"
              disabled={busy || icon === (value.icon ?? 'pin')}
              onClick={() => void save({ profile, icon })}
            >
              İkonu kaydet
            </button>
          </div>
          <p>{value.address}</p>
          <div>Yayındaki konum · {value.pin ? <PointLink point={value.pin} /> : 'Henüz yok'}</div>
          {change ? (
            <div>
              {change.status === 'pending'
                ? 'Yönetici onayı bekleniyor. Yayındaki konum değişmedi.'
                : 'Talep reddedildi. ' + change.reason}{' '}
              {change.proposed ? <PointLink point={change.proposed} /> : 'İşaretin kaldırılması'}
            </div>
          ) : null}
          {change?.status === 'pending' ? (
            <button type="button" className={secondary} onClick={() => reload((n) => n + 1)}>
              Durumu yenile
            </button>
          ) : (
            <>
              <CoordinateField disabled={busy} initial={value.pin} onChange={setPoint} />
              <div className="ss-form__actions">
                <button
                  type="button"
                  className={primary}
                  disabled={
                    busy ||
                    !point ||
                    (!!value.pin && !!point && format(value.pin) === format(point))
                  }
                  onClick={() => {
                    if (point)
                      void save({ profile, ...point, category: value.pin?.category ?? 'other' });
                  }}
                >
                  {value.reviewed ? 'Değişikliği onaya gönder' : 'Doğrula ve yayınla'}
                </button>
                {value.pin ? (
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Onaylanırsa işaret ve eski yoğunluk bilgileri kaldırılacak. Talep gönderilsin mi?',
                        )
                      )
                        void save({ profile, remove: true });
                    }}
                  >
                    Kaldırma talebi gönder
                  </button>
                ) : null}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
