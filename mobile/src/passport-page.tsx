import React, { useState } from 'react';
import { Linking, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  passportResponseSchema,
  passportShareStateSchema,
  type PassportShareState,
} from '@sosyospark/contracts';
import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import { DataResource } from './data';
import { api, API_ORIGIN } from './runtime';
import { PassportBook, PassportHeading } from './passport-book';
import { Button, Card, Txt, useAction } from './ui';
import { SelectField } from './forms';

export function passportShareUrl(state: PassportShareState): string | null {
  return state.enabled && state.shareId
    ? `${API_ORIGIN}/passport/share/${encodeURIComponent(state.shareId)}?preview=logo-v1`
    : null;
}
export function PassportPage({ username }: { username?: string }) {
  const { busy, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 16, paddingBottom: 32 }}
    >
      <DataResource
        embedded
        path={
          username
            ? `/api/v1/passport/users/${encodeURIComponent(username)}`
            : '/api/v1/passport/me'
        }
        parse={passportResponseSchema.parse}
      >
        {(data, refresh) => (
          <View style={{ gap: 16 }}>
            <PassportHeading />
            <PassportBook
              profile={data.profile}
              badges={data.badges}
              attendance={data.attendance}
            />
            {data.isOwner ? (
              <>
                <PassportSharePanel initial={data.share ?? { enabled: false, shareId: null }} />
                <Card>
                  <SelectField
                    label="Pasaport görünürlüğü"
                    value={data.visibility}
                    disabled={busy}
                    options={[
                      { id: 'private', name: 'Yalnız ben' },
                      { id: 'friends', name: 'Arkadaşlarım' },
                      { id: 'public', name: 'Giriş yapmış herkes' },
                    ]}
                    onChange={(value) =>
                      void run(async () => {
                        setSaved(false);
                        await api('/api/v1/passport/me/visibility', {
                          method: 'PATCH',
                          body: { visibility: value },
                        });
                        setSaved(true);
                        refresh();
                      })
                    }
                  />
                  <Txt muted>
                    Bu ayar anonim paylaşımı açmaz. Rozetlerin ve kazanılmış damgaların görünür.
                    Etkinlik ve grup ayrıntıların paylaşılmaz. Yetkili süper yöneticiler
                    inceleyebilir.
                  </Txt>
                  {saved ? <Txt>Görünürlük kaydedildi.</Txt> : null}
                </Card>
              </>
            ) : null}
          </View>
        )}
      </DataResource>
    </ScrollView>
  );
}
export function PassportSharePanel({ initial }: { initial: PassportShareState }) {
  const [state, setState] = useState(initial),
    [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState('');
  const { busy, run } = useAction(),
    url = passportShareUrl(state);
  const save = (enabled: boolean) =>
    void run(async () => {
      setState(
        await api(
          '/api/v1/passport/me/share',
          { method: 'PATCH', body: { enabled } },
          passportShareStateSchema.parse,
        ),
      );
      setConfirm(false);
      setMessage(
        enabled ? 'Paylaşım açıldı.' : 'Paylaşım kapatıldı. Eski bağlantı artık çalışmaz.',
      );
    });
  return (
    <Card>
      <Txt large>Pasaportumu Paylaş</Txt>
      {!url ? (
        <>
          <Button title="Pasaportumu Paylaş" disabled={busy} onPress={() => setConfirm(true)} />
          {confirm ? (
            <>
              <Txt>
                Bağlantıya sahip herkes adını, profil fotoğrafını, üyelik tarihini, son 12 rozetini
                ve doğrulanmış katılım tarihlerini görebilir. Etkinlik adları ve konumları, doğum
                tarihi ve yaşadığın il/ilçe paylaşılmaz. Paylaşımı istediğin zaman kapatabilirsin.
              </Txt>
              <Button
                title="Pasaportumu paylaşılabilir yap"
                disabled={busy}
                onPress={() => save(true)}
              />
              <Button secondary title="Vazgeç" disabled={busy} onPress={() => setConfirm(false)} />
            </>
          ) : null}
        </>
      ) : (
        <>
          <Button
            title="WhatsApp"
            onPress={() =>
              void Linking.openURL(
                `https://wa.me/?${new URLSearchParams({ text: `SosyoSpark Sosyal Pasaportum ${url}` })}`,
              )
            }
          />
          <Button
            title="X"
            onPress={() =>
              void Linking.openURL(
                `https://twitter.com/intent/tweet?${new URLSearchParams({ text: 'SosyoSpark Sosyal Pasaportum', url })}`,
              )
            }
          />
          <Button
            title="Linki Kopyala"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await Clipboard.setStringAsync(url);
                setMessage('Bağlantı kopyalandı.');
              })
            }
          />
          <Button
            title="Diğer uygulamalarla paylaş"
            onPress={() =>
              void Share.share({ title: 'SosyoSpark Sosyal Pasaportum', message: url })
            }
          />
          <Button title="Paylaşımı Kapat" disabled={busy} onPress={() => save(false)} />
        </>
      )}
      {message ? <Txt>{message}</Txt> : null}
    </Card>
  );
}
