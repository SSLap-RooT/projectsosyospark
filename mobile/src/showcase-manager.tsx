import React, { useState } from 'react';
import { View } from 'react-native';
import {
  createShowcaseItemRequestSchema,
  updateShowcaseItemRequestSchema,
  showcaseItemImageSchema,
  type ShowcaseItemDetail,
} from '@sosyospark/contracts';
import * as showcase from './reference-api/showcase';
import { useApp } from './app-context';
import { Query } from './screen-kit';
import { NativeForm, text, type FormSpec } from './native-form';
import { Button, Card, Txt, useAction } from './ui';
import { RemoteImage, Avatar } from './remote-media';
import { chooseMedia, uploadMedia } from './media';
import { useMessages } from './locale';
import { priceText } from './showcase';
import { tlToKurus } from './reference-api/finance';

export function ShowcaseInboxPage() {
  const { navigate } = useApp(),
    m = useMessages();
  return (
    <Query identity="showcase-inbox" load={showcase.fetchShowcaseConversations}>
      {(data) => (
        <>
          <Txt large translateText>
            Vitrin mesajları
          </Txt>
          {data.conversations.length ? (
            data.conversations.map((conversation) => (
              <Card key={conversation.publicId}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Avatar
                    name={conversation.otherUser.displayName}
                    uri={conversation.otherUser.avatarUrl}
                  />
                  <View>
                    <Txt>{conversation.otherUser.displayName}</Txt>
                    <Txt muted>{conversation.item.title}</Txt>
                  </View>
                </View>
                <Txt>{conversation.lastMessagePreview}</Txt>
                <Button
                  title={`Mesajları aç${conversation.unreadCount ? ` · ${conversation.unreadCount}` : ''}`}
                  onPress={() =>
                    navigate({ name: 'showcaseConversation', id: conversation.publicId })
                  }
                />
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted translateText>
                {m.showcase.emptyConversations}
              </Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
export function ShowcaseStorePage({ username }: { username: string }) {
  const { navigate } = useApp();
  return (
    <Query
      identity={`showcase-store/${username}`}
      load={() => showcase.fetchPublicShowcase(username)}
    >
      {(data) => (
        <>
          <Txt large>@{username} · Vitrin</Txt>
          {data.items.length ? (
            data.items.map((item) => (
              <Card key={item.publicId}>
                <RemoteImage uri={item.coverImageUrl} style={{ width: '100%', aspectRatio: 1 }} />
                <Txt large>{item.title}</Txt>
                <Txt>{priceText(item.priceKurus)}</Txt>
                <Button
                  secondary
                  title="Ürünü incele"
                  onPress={() => navigate({ name: 'showcaseItem', id: item.publicId })}
                />
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted translateText>
                Vitrinde henüz bir ürün yok.
              </Txt>
            </Card>
          )}
          {data.isOwner ? (
            <Button title="Vitrinimi yönet" onPress={() => navigate({ name: 'myShowcase' })} />
          ) : null}
        </>
      )}
    </Query>
  );
}

export function MyShowcasePage() {
  const { navigate } = useApp(),
    { busy, run } = useAction(),
    m = useMessages();
  const [editing, setEditing] = useState<string | 'new' | null>(null),
    [revision, setRevision] = useState(0);
  return (
    <Query identity={`my-showcase/${revision}`} load={showcase.fetchMyShowcase}>
      {(data, refresh) => (
        <>
          <Txt large translateText>
            Vitrinim
          </Txt>
          <Txt muted>
            {data.activeCount} / {data.maxActiveAllowed} aktif ürün
          </Txt>
          {data.accessState === 'expired' ? (
            <Card>
              <Txt translateText>Vitrin erişiminin süresi dolmuş.</Txt>
              <Button title="Premium" onPress={() => navigate({ name: 'premium' })} />
            </Card>
          ) : (
            <Button title="Ürün ekle" onPress={() => setEditing('new')} />
          )}
          {editing === 'new' ? (
            <ShowcaseEditor
              onSaved={() => {
                setEditing(null);
                refresh();
              }}
            />
          ) : null}
          {data.items.map((item) => (
            <Card key={item.publicId}>
              {item.coverImageUrl ? (
                <RemoteImage uri={item.coverImageUrl} style={{ width: '100%', aspectRatio: 1.5 }} />
              ) : null}
              <Txt large>{item.title}</Txt>
              <Txt>{priceText(item.priceKurus)}</Txt>
              <Txt muted>{item.status}</Txt>
              <Button
                secondary
                title="Düzenle ve fotoğraflar"
                onPress={() => setEditing(editing === item.publicId ? null : item.publicId)}
              />
              {editing === item.publicId ? (
                <Query
                  embedded
                  identity={`showcase-editor/${item.publicId}`}
                  load={() => showcase.fetchShowcaseItem(item.publicId)}
                >
                  {(detail, reload) => (
                    <ShowcaseEditor
                      item={detail}
                      onSaved={() => {
                        setEditing(null);
                        refresh();
                      }}
                      onPhotosChanged={reload}
                    />
                  )}
                </Query>
              ) : null}
              {item.status === 'draft' || item.status === 'archived' ? (
                <Button
                  title="Yayınla"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      await showcase.publishShowcaseItem(item.publicId);
                      refresh();
                    })
                  }
                />
              ) : null}
              {item.status === 'active' ? (
                <Button
                  secondary
                  title="Rezerve et"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      await showcase.reserveShowcaseItem(item.publicId);
                      refresh();
                    })
                  }
                />
              ) : null}
              {item.status === 'active' || item.status === 'reserved' ? (
                <>
                  <Button
                    secondary
                    title="Satıldı olarak işaretle"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await showcase.soldShowcaseItem(item.publicId);
                        refresh();
                      })
                    }
                  />
                  <Button
                    secondary
                    title="Arşivle"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await showcase.archiveShowcaseItem(item.publicId);
                        refresh();
                      })
                    }
                  />
                </>
              ) : null}
              <Button
                secondary
                title="Ürün sayfası"
                onPress={() => navigate({ name: 'showcaseItem', id: item.publicId })}
              />
            </Card>
          ))}
          {!data.items.length ? (
            <Card>
              <Txt muted>{m.showcase.emptyTitle}</Txt>
            </Card>
          ) : null}
          <Button
            secondary
            title="Vitrin mesajları"
            onPress={() => navigate({ name: 'showcaseInbox' })}
          />
        </>
      )}
    </Query>
  );
}
function ShowcaseEditor({
  item,
  onSaved,
  onPhotosChanged,
}: {
  item?: ShowcaseItemDetail;
  onSaved: () => void;
  onPhotosChanged?: () => void;
}) {
  const m = useMessages(),
    { busy, run } = useAction();
  const fields: FormSpec[] = [
    { name: 'title', label: m.showcase.formTitleLabel, maxLength: 120 },
    { name: 'description', label: 'Açıklama', kind: 'textarea', maxLength: 5000 },
    { name: 'price', label: 'Fiyat (TL)', kind: 'money' },
    {
      name: 'itemType',
      label: 'Ürün türü',
      kind: 'select',
      options: [
        { id: 'second_hand', name: 'İkinci el' },
        { id: 'handmade', name: 'El yapımı' },
        { id: 'new_unused', name: 'Yeni / kullanılmamış' },
      ],
    },
    {
      name: 'deliveryMethod',
      label: 'Teslimat',
      kind: 'select',
      options: [
        { id: 'in_person', name: 'Elden teslim' },
        { id: 'shipping', name: 'Kargo' },
        { id: 'negotiable', name: 'Görüşülür' },
      ],
    },
  ];
  const amount = item
    ? `${BigInt(item.priceKurus) / 100n},${(BigInt(item.priceKurus) % 100n).toString().padStart(2, '0')}`
    : '';
  return (
    <>
      <NativeForm
        embedded
        title={item ? 'Ürünü düzenle' : 'Ürün ekle'}
        fields={fields}
        initial={{
          title: item?.title ?? '',
          description: item?.description ?? '',
          price: amount,
          itemType: item?.itemType ?? 'second_hand',
          deliveryMethod: item?.deliveryMethod ?? 'in_person',
        }}
        onSubmit={async (values) => {
          const body = {
            title: text(values, 'title'),
            description: text(values, 'description'),
            priceKurus: tlToKurus(text(values, 'price')),
            itemType: text(values, 'itemType'),
            deliveryMethod: text(values, 'deliveryMethod'),
          };
          if (item)
            await showcase.updateShowcaseItem(
              item.publicId,
              updateShowcaseItemRequestSchema.parse(body),
            );
          else await showcase.createShowcaseItem(createShowcaseItemRequestSchema.parse(body));
          onSaved();
        }}
      />
      {item ? (
        <Card>
          <Txt large translateText>
            Fotoğraflar
          </Txt>
          {item.images.map((image) => (
            <View key={image.id} style={{ gap: 8 }}>
              <RemoteImage uri={image.imageUrl} style={{ width: '100%', aspectRatio: 1.5 }} />
              <Button
                secondary
                title="Fotoğrafı kaldır"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await showcase.deleteShowcaseImage(item.publicId, image.id);
                    onPhotosChanged?.();
                  })
                }
              />
            </View>
          ))}
          <Button
            secondary
            title="Fotoğraf ekle"
            disabled={busy || item.images.length >= 5}
            onPress={() =>
              void run(async () => {
                const asset = await chooseMedia(false);
                if (!asset) return;
                await uploadMedia(
                  `/api/v1/showcase/items/${encodeURIComponent(item.publicId)}/images`,
                  asset,
                  (value) => value,
                );
                onPhotosChanged?.();
              })
            }
          />
        </Card>
      ) : (
        <Card>
          <Txt muted translateText>
            Ürünü kaydettikten sonra fotoğraflarını ekleyebilirsin.
          </Txt>
        </Card>
      )}
    </>
  );
}
