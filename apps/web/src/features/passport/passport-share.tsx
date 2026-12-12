'use client';

import { useState } from 'react';
import type { PassportShareState } from '@sosyospark/contracts';
import { updatePassportShare } from './passport-api';
import styles from './passport.module.css';

export function shareLinks(url: string) {
  const text = 'SosyoSpark Sosyal Pasaportum';
  return {
    whatsapp: `https://wa.me/?${new URLSearchParams({ text: `${text} ${url}` })}`,
    x: `https://twitter.com/intent/tweet?${new URLSearchParams({ text, url })}`,
  };
}
export function PassportShare({ initial }: { initial: PassportShareState }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const url =
    state.enabled && state.shareId && typeof window !== 'undefined'
      ? `${window.location.origin}/passport/share/${state.shareId}?preview=logo-v1`
      : '';
  const links = shareLinks(url);
  async function save(enabled: boolean) {
    setBusy(true);
    setMessage('');
    try {
      setState(await updatePassportShare(enabled));
      setConfirm(false);
      setManual(false);
      setMessage(
        enabled ? 'Paylaşım açıldı.' : 'Paylaşım kapatıldı. Eski bağlantı artık çalışmaz.',
      );
    } catch {
      setMessage('Paylaşım ayarı kaydedilemedi. Lütfen yeniden deneyin.');
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard');
      await navigator.clipboard.writeText(url);
      setMessage('Bağlantı kopyalandı.');
    } catch {
      setManual(true);
      setMessage('Bağlantıyı aşağıdaki alandan seçip kopyalayabilirsiniz.');
    }
  }
  async function nativeShare() {
    try {
      await navigator.share({ title: 'SosyoSpark Sosyal Pasaportum', url });
    } catch (error) {
      if (!(
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        error.name === 'AbortError'
      ))
        await copy();
    }
  }
  return (
    <section className={styles.privacy} aria-label="Pasaport paylaşımı">
      <h2>Pasaportumu Paylaş</h2>
      {!state.enabled ? (
        <>
          <button className="ss-button" disabled={busy} onClick={() => setConfirm(true)}>
            Pasaportumu Paylaş
          </button>
          {confirm ? (
            <div>
              <p>
                Bağlantıya sahip herkes adını, profil fotoğrafını, üyelik tarihini, son 12 rozetini
                ve doğrulanmış katılım tarihlerini görebilir. Etkinlik adları ve konumları, doğum
                tarihi ve yaşadığın il/ilçe paylaşılmaz. Paylaşımı istediğin zaman kapatabilirsin.
              </p>
              <button className="ss-button" disabled={busy} onClick={() => void save(true)}>
                Pasaportumu paylaşılabilir yap
              </button>
              <button className="ss-button" disabled={busy} onClick={() => setConfirm(false)}>
                Vazgeç
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div className={styles.shareActions}>
          <a className="ss-button" href={links.whatsapp} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
          <a className="ss-button" href={links.x} target="_blank" rel="noopener noreferrer">
            X
          </a>
          <button className="ss-button" disabled={busy} onClick={() => void copy()}>
            Linki Kopyala
          </button>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
            <button className="ss-button" onClick={() => void nativeShare()}>
              Diğer uygulamalarla paylaş
            </button>
          ) : null}
          <button className="ss-button" disabled={busy} onClick={() => void save(false)}>
            Paylaşımı Kapat
          </button>
          {manual ? (
            <label>
              Paylaşım bağlantısı
              <input readOnly value={url} onFocus={(event) => event.target.select()} />
            </label>
          ) : null}
        </div>
      )}
      <p role="status">{busy ? 'Kaydediliyor…' : message}</p>
    </section>
  );
}
