import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, View } from 'react-native';
import {
  storiesResponseSchema,
  getStoryResponseSchema,
  storyLikeResponseSchema,
  storySaveResponseSchema,
  uploadPostMediaResponseSchema,
  createStoryResponseSchema,
  mentionSearchResponseSchema,
  STORY_TEXT_MAX_LENGTH,
  groupStoriesIntoRings,
  type Story,
  type StoriesResponse,
} from '@sosyospark/contracts';
import type { ImagePickerAsset } from 'expo-image-picker';
import { api, API_ORIGIN } from './runtime';
import { chooseMedia, uploadMedia, NativeVideo } from './media';
import { Button, Card, Field, Txt, styles, useAction, useTheme } from './ui';
import {
  IconBookmark,
  IconChevronRight,
  IconClose,
  IconHeart,
  IconPlusCircle,
  IconSend,
  IconTrash,
} from './icons';
import { FormField, f } from './forms';
import { RemoteImage } from './remote-media';
import { useLiveUpdate, resourceMatches } from './live-updates';

export function StoryStrip({ viewerUserId }: { viewerUserId: string }) {
  const c = useTheme();
  const [data, setData] = useState<StoriesResponse | null>(null),
    [error, setError] = useState(false),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    [draft, setDraft] = useState<ImagePickerAsset | null>(null),
    [text, setText] = useState('');
  const { busy, run } = useAction();
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    void api('/api/v1/stories', { signal: controller.signal }, storiesResponseSchema.parse)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [revision]);
  useLiveUpdate(
    (event) => resourceMatches('stories', event),
    () => setRevision((value) => value + 1),
  );
  const rings = data?.rings.length
    ? data.rings
    : groupStoriesIntoRings(data?.stories ?? [], viewerUserId);
  const addDisabled =
    busy ||
    Boolean(
      data?.quota &&
      (data.quota.activeCount >= data.quota.maxActive ||
        data.quota.dailyCount >= data.quota.dailyLimit),
    );
  return (
    <View
      style={{ backgroundColor: c.card, borderRadius: 8, paddingVertical: 14, marginBottom: 12 }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, gap: 14 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hikâye ekle"
          disabled={addDisabled}
          onPress={() =>
            void run(async () => {
              const asset = await chooseMedia();
              if (asset) {
                setText('');
                setDraft(asset);
              }
            })
          }
          style={{ width: 72, alignItems: 'center', gap: 6, opacity: addDisabled ? 0.5 : 1 }}
        >
          <View
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              borderWidth: 1,
              borderColor: c.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconPlusCircle size={26} color={c.accent} />
          </View>
          <Text numberOfLines={1} style={[f.hint, { color: c.text }]}>
            Hikâye ekle
          </Text>
        </Pressable>
        {rings.map((ring) => (
          <Pressable
            key={ring.author.userId}
            accessibilityRole="button"
            accessibilityLabel={`${ring.author.displayName}, ${ring.storyCount} hikâye`}
            onPress={() => setSelected(ring.startPublicId)}
            style={{ width: 72, alignItems: 'center', gap: 6 }}
          >
            <View
              style={{
                padding: 3,
                borderRadius: 34,
                borderWidth: 2,
                borderColor: ring.viewedByViewer ? c.border : c.accent,
              }}
            >
              <RemoteImage
                uri={ring.previewUrl}
                style={{ width: 54, height: 54, borderRadius: 27 }}
              />
            </View>
            <Text numberOfLines={1} style={[f.hint, { color: c.text }]}>
              {ring.author.userId === viewerUserId ? 'Hikâyen' : ring.author.displayName}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {error ? (
        <Button
          secondary
          title="Hikâyeler yüklenemedi. Yeniden dene"
          onPress={() => setRevision((v) => v + 1)}
        />
      ) : null}
      <StoryViewer
        id={selected}
        onClose={() => {
          setSelected(null);
          setRevision((v) => v + 1);
        }}
      />
      <Modal
        visible={Boolean(draft)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) setDraft(null);
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            padding: 20,
            backgroundColor: 'rgba(0,0,0,.5)',
          }}
        >
          <View style={{ padding: 20, borderRadius: 8, gap: 14, backgroundColor: c.card }}>
            <Txt large translateText>
              Hikâye ekle
            </Txt>
            <Txt muted translateText>
              Fotoğraf veya en fazla 15 saniyelik video paylaş. İstersen 50 karakterlik bir yazı
              ekle.
            </Txt>
            {draft ? (
              draft.type === 'video' ? (
                <NativeVideo uri={draft.uri} local />
              ) : (
                <Image source={{ uri: draft.uri }} style={styles.image} />
              )
            ) : null}
            <FormField
              label="Hikâye yazısı (isteğe bağlı)"
              value={text}
              onChangeText={setText}
              maxLength={STORY_TEXT_MAX_LENGTH}
              editable={!busy}
            />
            <Txt muted>
              {text.length}/{STORY_TEXT_MAX_LENGTH}
            </Txt>
            <Button
              title={busy ? 'Paylaşılıyor…' : 'Hikâyeyi paylaş'}
              disabled={busy || !draft}
              onPress={() =>
                void run(async () => {
                  if (!draft) return;
                  const media = await uploadMedia(
                    '/api/v1/stories/media',
                    draft,
                    uploadPostMediaResponseSchema.parse,
                  );
                  const result = await api(
                    '/api/v1/stories',
                    {
                      method: 'POST',
                      body: {
                        mediaToken: media.mediaToken,
                        text: text.trim() || null,
                        visibility: 'public',
                      },
                    },
                    createStoryResponseSchema.parse,
                  );
                  setDraft(null);
                  setRevision((v) => v + 1);
                  setSelected(result.story.publicId);
                })
              }
            />
            <Button secondary title="Vazgeç" disabled={busy} onPress={() => setDraft(null)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function StoryViewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const c = useTheme();
  const touchStart = useRef<number | null>(null);
  const [items, setItems] = useState<Story[]>([]),
    [index, setIndex] = useState(0),
    [error, setError] = useState(false),
    [shareOpen, setShare] = useState(false),
    [recipient, setRecipient] = useState('');
  const { busy, run } = useAction();
  useEffect(() => {
    setItems([]);
    setShare(false);
    setRecipient('');
    setError(false);
    setIndex(0);
    if (!id) return;
    const controller = new AbortController();
    void api(
      `/api/v1/stories/${encodeURIComponent(id)}`,
      { signal: controller.signal },
      getStoryResponseSchema.parse,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const session = data.items.length ? data.items : [data.story];
        setItems(session);
        setIndex(
          Math.max(
            0,
            session.findIndex((s) => s.publicId === data.story.publicId),
          ),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [id]);
  const story = items[index];
  const updateStory = (value: Partial<Story>) =>
    setItems((old) => old.map((s, i) => (i === index ? { ...s, ...value } : s)));
  const action = (label: string, icon: React.ReactNode, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      {icon}
    </Pressable>
  );
  return (
    <Modal visible={Boolean(id)} animationType="fade" onRequestClose={onClose}>
      <View
        onTouchStart={(event) => {
          touchStart.current = event.nativeEvent.pageX;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (start === null) return;
          const delta = event.nativeEvent.pageX - start;
          if (delta < -48) {
            if (index < items.length - 1) setIndex((value) => value + 1);
            else onClose();
          } else if (delta > 48 && index > 0) setIndex((value) => value - 1);
        }}
        style={{ flex: 1, paddingTop: 40, paddingBottom: 24, backgroundColor: '#000000' }}
      >
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 12 }}>
          {items.map((s, i) => (
            <View
              key={s.publicId}
              style={{
                flex: 1,
                height: 3,
                backgroundColor: i <= index ? '#FFFFFF' : '#555555',
                borderRadius: 2,
              }}
            />
          ))}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text style={[f.text, { color: '#FFFFFF', flex: 1 }]}>{story?.author.displayName}</Text>
          {story?.viewerCanDelete
            ? action('Hikâyeyi sil', <IconTrash size={22} color="#FFFFFF" />, () =>
                Alert.alert('Hikâyeyi sil', 'Bu hikâye silinsin mi?', [
                  { text: 'Vazgeç', style: 'cancel' },
                  {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: () =>
                      void run(async () => {
                        await api(`/api/v1/stories/${story.publicId}`, { method: 'DELETE' });
                        onClose();
                      }),
                  },
                ]),
              )
            : null}
          {action('Kapat', <IconClose size={24} color="#FFFFFF" />, onClose)}
        </View>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {story ? (
            story.media.mimeType.startsWith('video/') ? (
              <NativeVideo
                key={story.publicId}
                uri={story.media.url}
                story
                style={{ width: '100%', height: '100%' }}
              />
            ) : (
              <RemoteImage
                uri={story.media.url}
                resizeMode="contain"
                style={{ width: '100%', height: '100%' }}
              />
            )
          ) : error ? (
            <Text style={[f.text, { color: '#FFFFFF', textAlign: 'center' }]}>
              Bu hikâye artık görüntülenemiyor.
            </Text>
          ) : (
            <ActivityIndicator color="#FFFFFF" />
          )}
        </View>
        {story?.text ? (
          <Text style={[f.text, { color: '#FFFFFF', padding: 16, textAlign: 'center' }]}>
            {story.text}
          </Text>
        ) : null}
        {story ? (
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }}
          >
            {action(
              'Önceki hikâye',
              <IconChevronRight
                size={24}
                color="#FFFFFF"
                style={{ transform: [{ rotate: '180deg' }] }}
              />,
              () => {
                if (index > 0) setIndex((v) => v - 1);
              },
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {!story.viewerCanDelete ? (
                <>
                  {action(
                    story.likedByViewer ? 'Beğeniyi kaldır' : 'Beğen',
                    <IconHeart size={24} color={story.likedByViewer ? '#FF99A4' : '#FFFFFF'} />,
                    () =>
                      void run(async () => {
                        const result = await api(
                          `/api/v1/stories/${story.publicId}/like`,
                          { method: story.likedByViewer ? 'DELETE' : 'POST' },
                          storyLikeResponseSchema.parse,
                        );
                        updateStory({ likedByViewer: result.liked, likeCount: result.likeCount });
                      }),
                  )}
                  {action(
                    story.savedByViewer ? 'Kaydı kaldır' : 'Kaydet',
                    <IconBookmark size={24} color={story.savedByViewer ? '#50B5FF' : '#FFFFFF'} />,
                    () =>
                      void run(async () => {
                        const result = await api(
                          `/api/v1/stories/${story.publicId}/save`,
                          { method: story.savedByViewer ? 'DELETE' : 'POST' },
                          storySaveResponseSchema.parse,
                        );
                        updateStory({ savedByViewer: result.saved });
                      }),
                  )}
                  {action('Mesajla paylaş', <IconSend size={24} color="#FFFFFF" />, () =>
                    setShare((v) => !v),
                  )}
                </>
              ) : (
                <Text style={[f.hint, { color: '#FFFFFF' }]}>{story.viewerCount} görüntüleme</Text>
              )}
            </View>
            {action('Sonraki hikâye', <IconChevronRight size={24} color="#FFFFFF" />, () => {
              if (index < items.length - 1) setIndex((v) => v + 1);
              else onClose();
            })}
          </View>
        ) : null}
        {shareOpen && story ? (
          <View style={{ padding: 16, backgroundColor: c.card }}>
            <Field
              label="Göndermek istediğin kullanıcı adı"
              value={recipient}
              onChangeText={setRecipient}
              autoCapitalize="none"
            />
            <Button
              title="Gönder"
              disabled={busy || recipient.trim().length < 2}
              onPress={() =>
                void run(async () => {
                  const result = await api(
                    `/api/v1/posts/mentions/search?q=${encodeURIComponent(recipient.trim())}&limit=8`,
                    {},
                    mentionSearchResponseSchema.parse,
                  );
                  const target = result.users.find((u) => u.username === recipient.trim());
                  if (!target) {
                    Alert.alert('SosyoSpark', 'Kullanıcı bulunamadı.');
                    return;
                  }
                  await api(`/api/v1/stories/${story.publicId}/share-dm`, {
                    method: 'POST',
                    body: { recipientUserId: target.userId },
                  });
                  setShare(false);
                  setRecipient('');
                })
              }
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
