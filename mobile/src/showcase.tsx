import { Query } from './screen-kit';
import { LiveThread } from './live-thread';
import { useApp } from './app-context';
import { dateTime } from './format';
import React, { useState } from 'react';
import { View } from 'react-native';
import {
  showcaseItemResponseSchema,
  showcaseMessagesResponseSchema,
  showcaseConversationSchema,
  createShowcaseConversationRequestSchema,
  sendShowcaseMessageRequestSchema,
} from '@sosyospark/contracts';
import type { Route } from '../App';
import { api } from './runtime';
import { DataResource } from './data';
import { Avatar, RemoteImage } from './remote-media';
import { Button, Card, Field, Txt, styles, useAction } from './ui';

export const priceText = (kurus: string) =>
  `${BigInt(kurus) / 100n},${(BigInt(kurus) % 100n).toString().padStart(2, '0')} TL`;
export function ShowcaseItemPage({
  id,
  navigate,
}: {
  id: string;
  navigate: (route: Route) => void;
}) {
  const [message, setMessage] = useState('');
  const { busy, run } = useAction();
  return (
    <DataResource
      path={`/api/v1/showcase/items/${encodeURIComponent(id)}`}
      parse={showcaseItemResponseSchema.parse}
    >
      {({ item }) => (
        <>
          {item.images.map((image) => (
            <RemoteImage
              key={image.id}
              uri={image.imageUrl}
              style={styles.image}
              accessibilityLabel={item.title}
            />
          ))}
          <Card>
            <Txt large>{item.title}</Txt>
            <Txt large>{priceText(item.priceKurus)}</Txt>
            <Txt>{item.description}</Txt>
            <Txt muted>
              {item.location.districtName} · {item.location.provinceName}
            </Txt>
            <Txt muted>
              {
                {
                  active: 'Satışta',
                  reserved: 'Rezerve',
                  sold: 'Satıldı',
                  draft: 'Taslak',
                  archived: 'Arşiv',
                  removed: 'Kaldırıldı',
                }[item.status]
              }{' '}
              · Son güncelleme {new Date(item.updatedAt).toLocaleString('tr-TR')}
            </Txt>
            <View style={styles.row}>
              <Avatar uri={item.owner.avatarUrl} name={item.owner.displayName} />
              <Txt>{item.owner.displayName}</Txt>
            </View>
            <Button
              secondary
              title="Satıcının profili"
              onPress={() => navigate({ name: 'profile', username: item.owner.username })}
            />
            {item.conversationPublicId ? (
              <Button
                title="Mesajları aç"
                onPress={() =>
                  navigate({ name: 'showcaseConversation', id: item.conversationPublicId! })
                }
              />
            ) : item.canMessage ? (
              <>
                <Field
                  label="Satıcıya mesaj"
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={2000}
                />
                <Button
                  title="Mesaj gönder"
                  disabled={busy || !message.trim()}
                  onPress={() =>
                    void run(async () => {
                      const body = createShowcaseConversationRequestSchema.parse({
                        itemPublicId: item.publicId,
                        initialMessage: message,
                      });
                      const result = await api(
                        '/api/v1/showcase/conversations',
                        { method: 'POST', body },
                        (v) =>
                          showcaseConversationSchema.parse(
                            (v as { conversation: unknown }).conversation,
                          ),
                      );
                      navigate({ name: 'showcaseConversation', id: result.publicId });
                    })
                  }
                />
              </>
            ) : null}
          </Card>
        </>
      )}
    </DataResource>
  );
}

export function ShowcaseConversationPage({ id }: { id: string }) {
  const [body, setBody] = useState(''),
    [canSend, setCanSend] = useState<boolean | null>(null);
  const { busy, run } = useAction();
  const { navigate } = useApp();
  const path = `/api/v1/showcase/conversations/${encodeURIComponent(id)}`;
  return (
    <Query
      embedded
      fill
      identity={path}
      load={() => api(path, {}, showcaseMessagesResponseSchema.parse)}
    >
      {(data) => (
        <>
          <View style={{ padding: 12 }}>
            <Txt large>{data.conversation.item.title}</Txt>
            <Button
              secondary
              title={data.conversation.otherUser.displayName}
              onPress={() =>
                navigate({ name: 'profile', username: data.conversation.otherUser.username })
              }
            />
          </View>
          <LiveThread
            path={path}
            messagePath={path}
            parse={(value) => {
              const result = showcaseMessagesResponseSchema.parse(value);
              setCanSend(result.canSendMessages);
              return { messages: result.messages, nextCursor: null };
            }}
            read={() => api(`${path}/read`, { method: 'POST' })}
            render={(message) => (
              <Card>
                <Txt muted>
                  {message.senderDisplayName} · {dateTime(message.createdAt)}
                </Txt>
                <Txt>{message.body}</Txt>
              </Card>
            )}
            composer={(refresh) =>
              (canSend ?? data.canSendMessages) ? (
                <View style={{ gap: 8 }}>
                  <Field
                    label="Mesajın"
                    multiline
                    value={body}
                    onChangeText={setBody}
                    maxLength={2000}
                  />
                  <Button
                    title="Gönder"
                    disabled={busy || !body.trim()}
                    onPress={() =>
                      void run(async () => {
                        const input = sendShowcaseMessageRequestSchema.parse({ body });
                        await api(`${path}/messages`, { method: 'POST', body: input });
                        setBody('');
                        await refresh();
                      })
                    }
                  />
                </View>
              ) : (
                <Txt muted translateText>
                  Bu konuşmaya şu anda mesaj gönderilemiyor.
                </Txt>
              )
            }
          />
        </>
      )}
    </Query>
  );
}
