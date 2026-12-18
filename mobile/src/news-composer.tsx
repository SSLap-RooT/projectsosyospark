import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import {
  newsEligibilitySchema,
  newsListSchema,
  newsItemSchema,
  newsSubmissionSchema,
  newsHistorySchema,
  uploadPostMediaResponseSchema,
  type NewsItem,
  type NewsEligibility,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { useApp } from './app-context';
import { useLocale } from './locale';
import { newsCopy } from './news-copy';
import { Button, Card, Txt, useAction } from './ui';
import { FormField, CheckboxField, SelectField } from './forms';
import { chooseMedia, NativeVideo, uploadMedia } from './media';
import { RemoteImage } from './remote-media';
import { ApiError } from './api-client';

export function NativeNewsComposer({ onPublished }: { onPublished: () => void }) {
  const { locale } = useLocale(),
    t = newsCopy[locale],
    { navigate, setComposeBusy } = useApp();
  const [eligibility, setEligibility] = useState<NewsEligibility | null>(null),
    [items, setItems] = useState<NewsItem[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [editing, setEditing] = useState<NewsItem | null>(null),
    [version, setVersion] = useState(0),
    [saved, setSaved] = useState(false);
  const { busy, run } = useAction();
  useEffect(() => {
    void run(load);
  }, []);
  useEffect(() => {
    setComposeBusy(busy);
    return () => setComposeBusy(false);
  }, [busy, setComposeBusy]);
  async function load() {
    const [e, page] = await Promise.all([
      api('/api/v1/news/eligibility', {}, newsEligibilitySchema.parse),
      api('/api/v1/news/mine', {}, newsListSchema.parse),
    ]);
    setEligibility(e);
    setItems(page.items);
    setCursor(page.nextCursor);
  }
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Txt large>{t.title}</Txt>
      <Txt muted>{t.hint}.</Txt>
      <Txt muted>{t.audience}</Txt>
      {eligibility ? (
        <>
          <Txt>
            {eligibility.provinceName} · {t.quota}:{' '}
            {eligibility.unlimited
              ? t.unlimited
              : `${Math.max(0, eligibility.dailyLimit - eligibility.submissionsToday)}/${eligibility.dailyLimit}`}
          </Txt>
          <Txt>
            {t.progress}: {eligibility.approvedCount}/10
          </Txt>
          {eligibility.reporterStatus === 'active' ? (
            <Txt>{t.reporter}</Txt>
          ) : eligibility.reporterStatus === 'revoked' ? (
            <Txt muted>{t.revoked}</Txt>
          ) : null}
          {editing ||
          eligibility.unlimited ||
          eligibility.submissionsToday < eligibility.dailyLimit ? (
            <NewsForm
              key={editing?.publicId ?? version}
              item={editing}
              reporter={eligibility.reporterStatus === 'active'}
              onCancel={() => setEditing(null)}
              onSaved={async (item) => {
                setEditing(null);
                setVersion((v) => v + 1);
                setSaved(true);
                await load();
                if (item.postPublicId && item.status === 'approved') onPublished();
              }}
            />
          ) : (
            <Txt muted>{t.quotaError}</Txt>
          )}
        </>
      ) : (
        <Button
          secondary
          disabled={busy}
          title={busy ? t.loading : t.retry}
          onPress={() => void run(load)}
        />
      )}
      {saved ? <Txt>{t.saved}</Txt> : null}
      <Txt large>{t.mine}</Txt>
      {!items.length ? (
        <Txt muted>{t.empty}</Txt>
      ) : (
        items.map((item) => (
          <Card key={item.publicId}>
            {item.media.map((media) =>
              media.mediaType === 'video' ? (
                <NativeVideo key={media.token} uri={media.url} />
              ) : (
                <RemoteImage
                  key={media.token}
                  uri={media.url}
                  style={{ width: '100%', aspectRatio: 1.5 }}
                />
              ),
            )}
            <Txt large bold>
              {item.title}
            </Txt>
            {item.body ? <Txt>{item.body}</Txt> : null}
            <Txt muted>{t[item.status]}</Txt>
            {item.reason ? <Txt>{item.reason}</Txt> : null}
            {item.publishedRevision && item.revision !== item.publishedRevision ? (
              <Txt muted>{t.revisionVisible}</Txt>
            ) : null}
            {item.postPublicId ? (
              <Button
                secondary
                title={t.viewPost}
                onPress={() => navigate({ name: 'post', id: item.postPublicId! })}
              />
            ) : null}
            <Button secondary title={t.edit} disabled={busy} onPress={() => setEditing(item)} />
            <NewsHistory id={item.publicId} />
            {item.status !== 'removed' ? <WithdrawNews item={item} onSaved={load} /> : null}
          </Card>
        ))
      )}
      {cursor ? (
        <Button
          secondary
          title={t.more}
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const page = await api(
                `/api/v1/news/mine?cursor=${encodeURIComponent(cursor)}`,
                {},
                newsListSchema.parse,
              );
              setItems((old) => [...old, ...page.items]);
              setCursor(page.nextCursor);
            })
          }
        />
      ) : null}
    </View>
  );
}
function NewsHistory({ id }: { id: string }) {
  const { locale } = useLocale(),
    t = newsCopy[locale],
    [events, setEvents] = useState<ReturnType<typeof newsHistorySchema.parse>['events'] | null>(
      null,
    );
  const { busy, run } = useAction();
  return (
    <>
      <Button
        secondary
        title={t.history}
        disabled={busy}
        onPress={() =>
          void run(async () => {
            setEvents(
              (await api(`/api/v1/news/${id}/history`, {}, newsHistorySchema.parse)).events,
            );
          })
        }
      />
      {events?.map((event, index) => (
        <Txt key={index}>
          {new Date(event.createdAt).toLocaleString(locale)} · {event.actorUsername ?? 'SosyoSpark'}{' '}
          · {(t as Record<string, string>)[event.action] ?? t.history}
          {event.reason ? ` — ${event.reason}` : ''}
        </Txt>
      ))}
    </>
  );
}
function WithdrawNews({ item, onSaved }: { item: NewsItem; onSaved: () => Promise<void> }) {
  const { locale } = useLocale(),
    t = newsCopy[locale],
    [open, setOpen] = useState(false),
    [reason, setReason] = useState('');
  const { busy, run } = useAction();
  return (
    <>
      <Button secondary title={t.remove} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <FormField label={t.reason} value={reason} onChangeText={setReason} maxLength={1000} />
          <Button
            secondary
            title={t.remove}
            disabled={busy || reason.trim().length < 5}
            onPress={() =>
              void run(async () => {
                await api(`/api/v1/news/${item.publicId}/decision`, {
                  method: 'POST',
                  body: { decision: 'remove', expectedRevision: item.revision, reason },
                });
                await onSaved();
              })
            }
          />
        </>
      ) : null}
    </>
  );
}
function NewsForm({
  item,
  reporter,
  onSaved,
  onCancel,
}: {
  item: NewsItem | null;
  reporter: boolean;
  onSaved: (item: NewsItem) => Promise<void>;
  onCancel: () => void;
}) {
  const { locale } = useLocale(),
    t = newsCopy[locale],
    { setComposeBusy } = useApp(),
    { busy, run } = useAction();
  const [title, setTitle] = useState(item?.title ?? ''),
    [body, setBody] = useState(item?.body ?? ''),
    [confirmed, setConfirmed] = useState(false),
    [publicArchive, setPublicArchive] = useState(item ? (item.publicArchive ?? false) : true),
    [category, setCategory] = useState<NonNullable<NewsItem['category']>>(item?.category ?? 'news');
  const [media, setMedia] = useState<
      { token: string; mediaType: 'image' | 'video'; url: string; local?: boolean }[]
    >(item?.media ?? []),
    [error, setError] = useState('');
  useEffect(() => {
    setComposeBusy(busy);
    return () => setComposeBusy(false);
  }, [busy, setComposeBusy]);
  async function upload(kind: 'gallery' | 'photo' | 'video') {
    let asset: ImagePicker.ImagePickerAsset | null = null;
    if (kind === 'gallery') asset = await chooseMedia();
    else {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError('Fotoğraf veya video çekmek için kamera izni gerekiyor.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: kind === 'video' ? ['videos'] : ['images'],
        quality: 1,
        exif: false,
      });
      if (!result.canceled) asset = result.assets[0] ?? null;
    }
    if (!asset) return;
    const uploaded = await uploadMedia(
      '/api/v1/posts/media',
      asset,
      uploadPostMediaResponseSchema.parse,
    );
    setMedia((old) => [
      ...old,
      {
        token: uploaded.mediaToken,
        mediaType: uploaded.media.mediaType,
        url: asset!.uri,
        local: true,
      },
    ]);
  }
  const label = publicArchive
    ? item
      ? t.publicRevise
      : reporter
        ? t.publicPublish
        : t.publicSubmit
    : item
      ? t.revise
      : reporter
        ? t.publish
        : t.submit;
  return (
    <View style={{ gap: 12 }}>
      <FormField
        label={t.heading}
        value={title}
        onChangeText={setTitle}
        maxLength={140}
        editable={!busy}
      />
      <FormField
        label={t.body}
        value={body}
        onChangeText={setBody}
        maxLength={1800}
        multiline
        editable={!busy}
      />
      <Txt muted>{t.mediaHint}</Txt>
      <SelectField
        label="Kategori"
        value={category}
        onChange={(v) => setCategory(v as typeof category)}
        disabled={busy}
        options={[
          { id: 'news', name: 'Gündem' },
          { id: 'announcements', name: 'Duyurular' },
          { id: 'culture', name: 'Kültür ve sanat' },
          { id: 'sports', name: 'Spor' },
          { id: 'community', name: 'Topluluk' },
        ]}
      />
      <CheckboxField value={publicArchive} onChange={setPublicArchive} disabled={busy}>
        Onaylanan haberimi, kullanıcı adımı ve görsellerimi herkese açık arşivde yayımla.
        Ziyaretçiler üye olmadan okuyabilir ve haber Google’da görünebilir. Seçimi kaldırırsan haber
        yalnızca ilindeki akışta yayımlanır.
      </CheckboxField>
      {(['gallery', 'photo', 'video'] as const).map((kind, index) => (
        <Button
          key={kind}
          secondary
          title={[t.media, t.camera, t.video][index]!}
          disabled={busy || media.length >= 4}
          onPress={() => void run(() => upload(kind))}
        />
      ))}
      {media.map((entry) => (
        <View key={entry.token} style={{ gap: 6 }}>
          {entry.local ? (
            entry.mediaType === 'video' ? (
              <PickedVideo uri={entry.url} />
            ) : (
              <Image source={{ uri: entry.url }} style={{ width: '100%', aspectRatio: 1.5 }} />
            )
          ) : entry.mediaType === 'video' ? (
            <NativeVideo uri={entry.url} />
          ) : (
            <RemoteImage uri={entry.url} style={{ width: '100%', aspectRatio: 1.5 }} />
          )}
          <Button
            secondary
            title="Kaldır"
            disabled={busy}
            onPress={() => setMedia((old) => old.filter((m) => m.token !== entry.token))}
          />
        </View>
      ))}
      <CheckboxField value={confirmed} onChange={setConfirmed} disabled={busy}>
        {t.ownership}
      </CheckboxField>
      {error ? <Txt>{error}</Txt> : null}
      <Button
        title={label}
        disabled={busy || !confirmed || title.trim().length < 5 || !media.length}
        onPress={() =>
          void run(async () => {
            setError('');
            try {
              const input = newsSubmissionSchema.parse({
                title,
                body,
                mediaTokens: media.map((m) => m.token),
                originalMediaConfirmed: true,
                publicArchive,
                category,
                ...(item ? { expectedRevision: item.revision } : {}),
              });
              const saved = await api(
                `/api/v1/news${item ? `/${item.publicId}` : ''}`,
                { method: item ? 'PATCH' : 'POST', body: input },
                newsItemSchema.parse,
              );
              await onSaved(saved);
            } catch (e) {
              setError(
                e instanceof ApiError && e.code === 'NEWS_MEDIA_INVALID'
                  ? t.mediaInvalid
                  : e instanceof ApiError && e.code === 'NEWS_DAILY_LIMIT'
                    ? t.quotaError
                    : t.error,
              );
            }
          })
        }
      />
      {item ? <Button secondary title={t.cancel} disabled={busy} onPress={onCancel} /> : null}
    </View>
  );
}

function PickedVideo({ uri }: { uri: string }) {
  const safe = /^(?:file|content):\/\//.test(uri) ? uri : null;
  const player = useVideoPlayer(safe);
  return (
    <VideoView player={player} nativeControls style={{ width: '100%', aspectRatio: 16 / 9 }} />
  );
}
