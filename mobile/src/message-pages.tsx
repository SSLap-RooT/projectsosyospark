import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  dmConversationsResponseSchema,
  dmConversationResponseSchema,
  dmMessagesResponseSchema,
  groupChatRoomsResponseSchema,
  groupChannelsResponseSchema,
  createGroupChannelSchema,
  groupChatMessagesResponseSchema,
  sendDmMessageSchema,
  sendGroupChatMessageSchema,
  systemMessagesResponseSchema,
  type GroupChatMessage,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query, Pages, Tabs } from './screen-kit';
import { DataResource } from './data';
import { Avatar } from './remote-media';
import { Button, Card, Field, Txt, styles, useAction } from './ui';
import { ReportForm } from './safety-pages';
import * as system from './reference-api/systemMessages';
import { routeFromWebUrl } from './web-navigation';
import { dateLocale } from './locale';
import { LiveThread } from './live-thread';
import { ActionSheet } from './action-sheet';
import { NativeForm, text, optionalText } from './native-form';

function MessageTabs({ current }: { current: string }) {
  const { navigate, user } = useApp();
  if (user.accountKind !== 'member') return null;
  return (
    <Tabs
      value={current}
      onChange={(id) =>
        navigate({ name: id as 'messages' | 'groupInbox' | 'systemInbox' | 'showcaseInbox' })
      }
      items={[
        { id: 'messages', label: 'Özel mesajlar' },
        { id: 'groupInbox', label: 'Grup mesajları' },
        { id: 'systemInbox', label: 'Sistem' },
        { id: 'showcaseInbox', label: 'Vitrin' },
      ]}
    />
  );
}
export function NativeMessagesPage() {
  const [name, change] = useState(''),
    [search, find] = useState('');
  const { navigate } = useApp();
  return (
    <Pages
      identity={'message-inbox/' + search}
      load={async (cursor) => {
        const result = await api(
          `/api/v1/conversations?limit=30&q=${encodeURIComponent(search)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          dmConversationsResponseSchema.parse,
        );
        return { items: result.conversations, nextCursor: result.nextCursor };
      }}
      itemKey={(c) => c.publicId}
      empty={search ? 'Eşleşen sohbet bulunamadı.' : 'Henüz bir sohbetin yok.'}
      header={
        <>
          <Txt large translateText>
            Mesajlar
          </Txt>
          <MessageTabs current="messages" />
          <Field
            label="Tüm konuşmalarda kişi ara"
            value={name}
            onChangeText={change}
            maxLength={80}
          />
          <Button secondary title="Ara" onPress={() => find(name.trim())} />
        </>
      }
      render={(conversation) => (
        <Card>
          <View style={styles.row}>
            <Avatar uri={conversation.peer.avatar.avatarUrl} name={conversation.peer.displayName} />
            <View>
              <Txt>
                {conversation.peer.displayName} ·{' '}
                {conversation.context?.type === 'event' ? 'Etkinlik' : 'Özel'}
              </Txt>
              <Txt muted>{conversation.lastMessagePreview}</Txt>
            </View>
          </View>
          <Button
            secondary
            title={`Sohbeti aç${conversation.unreadCount ? ` · ${conversation.unreadCount} yeni` : ''}`}
            onPress={() => navigate({ name: 'conversation', id: conversation.publicId })}
          />
        </Card>
      )}
    />
  );
}
export function GroupInboxPage() {
  const { navigate } = useApp();
  return (
    <Query
      identity="group-inbox"
      load={() => api('/api/v1/group-chats', {}, groupChatRoomsResponseSchema.parse)}
    >
      {(data) => (
        <>
          <Txt large translateText>
            Grup mesajları
          </Txt>
          <MessageTabs current="groupInbox" />
          {data.rooms.length ? (
            data.rooms.map((room) => (
              <Card key={`${room.groupSlug}/${room.channelSlug}`}>
                <Txt large>{room.groupName}</Txt>
                <Txt muted>{room.channelSlug}</Txt>
                <Txt>{room.lastMessagePreview}</Txt>
                <Button
                  title={`Sohbeti aç${room.unreadCount ? ` · ${room.unreadCount}` : ''}`}
                  onPress={() =>
                    navigate({
                      name: 'groupChat',
                      group: room.groupSlug,
                      channel: room.channelSlug,
                    })
                  }
                />
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted translateText>
                Henüz bir grup sohbetin yok.
              </Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
export function SystemInboxPage() {
  const { navigate } = useApp();
  const [archived, setArchived] = useState(false),
    [unread, setUnread] = useState(false);
  return (
    <Pages
      identity={`system-inbox/${archived}/${unread}`}
      load={async (cursor) => {
        const result = await api(
          `/api/v1/system-messages?limit=20&archived=${archived}&unread=${unread}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          systemMessagesResponseSchema.parse,
        );
        return { items: result.messages, nextCursor: result.nextCursor };
      }}
      itemKey={(message) => message.publicId}
      empty="Gelen kutunuz boş."
      header={
        <>
          <Txt large translateText>
            Sistem mesajları
          </Txt>
          <MessageTabs current="systemInbox" />
          <View style={styles.row}>
            <Button
              secondary={!archived}
              title={archived ? 'Gelen kutusu' : 'Arşiv'}
              onPress={() => setArchived(!archived)}
            />
            <Button secondary={!unread} title="Okunmamış" onPress={() => setUnread(!unread)} />
          </View>
        </>
      }
      render={(message) => (
        <Card>
          <Txt large>{message.subject}</Txt>
          <Txt muted>{message.senderLabel}</Txt>
          <Txt>{message.preview}</Txt>
          <Button
            title={message.readAt ? 'Mesajı aç' : 'Mesajı aç · Yeni'}
            onPress={() => navigate({ name: 'systemMessage', id: message.publicId })}
          />
        </Card>
      )}
    />
  );
}
export function SystemMessagePage({ id }: { id: string }) {
  const { navigate } = useApp(),
    { busy, run } = useAction();
  useEffect(() => {
    void system.markSystemMessageRead(id).catch(() => {});
  }, [id]);
  return (
    <Query identity={`system-message/${id}`} load={() => system.fetchSystemMessage(id)}>
      {(message, refresh) => {
        const target = message.ctaPath ? routeFromWebUrl(message.ctaPath) : null;
        return (
          <Card>
            <Txt large>{message.subject}</Txt>
            <Txt muted>
              {message.senderLabel} · {new Date(message.createdAt).toLocaleString(dateLocale())}
            </Txt>
            <Txt>{message.body}</Txt>
            <Txt muted translateText>
              Sistem mesajları yanıtlanamaz.
            </Txt>
            {target ? (
              <Button title={message.ctaLabel ?? 'Görüntüle'} onPress={() => navigate(target)} />
            ) : null}
            {!message.archivedAt ? (
              <Button
                secondary
                title="Arşivle"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await system.archiveSystemMessage(id);
                    refresh();
                  })
                }
              />
            ) : null}
          </Card>
        );
      }}
    </Query>
  );
}

export function NativeConversationPage({ id, draft }: { id: string; draft?: string }) {
  const [body, setBody] = useState(draft ?? ''),
    [report, setReport] = useState<string | null>(null);
  const { busy, run } = useAction(),
    { navigate } = useApp();
  const path = `/api/v1/conversations/${encodeURIComponent(id)}`;
  return (
    <Query
      embedded
      fill
      identity={`conversation/${id}`}
      load={() => api(path, {}, dmConversationResponseSchema.parse)}
    >
      {({ conversation }) => (
        <>
          <View style={[styles.row, { padding: 12 }]}>
            <Avatar uri={conversation.peer.avatar.avatarUrl} name={conversation.peer.displayName} />
            <Button
              secondary
              title={conversation.peer.displayName}
              onPress={() => navigate({ name: 'profile', username: conversation.peer.username })}
            />
          </View>
          <LiveThread
            path={path}
            parse={dmMessagesResponseSchema.parse}
            read={(latest) =>
              api(`${path}/read`, { method: 'POST', body: { messagePublicId: latest?.publicId } })
            }
            render={(message) => (
              <Card>
                <Txt muted>
                  {message.mine ? 'Sen' : message.senderUsername} ·{' '}
                  {new Date(message.createdAt).toLocaleString(dateLocale())}
                </Txt>
                <Txt>{message.body}</Txt>
                {!message.mine ? (
                  <Button
                    secondary
                    title="Mesajı bildir"
                    onPress={() => setReport(report === message.publicId ? null : message.publicId)}
                  />
                ) : null}
                {report === message.publicId ? (
                  <ReportForm targetType="dm_message" targetPublicId={message.publicId} />
                ) : null}
              </Card>
            )}
            composer={(refresh) =>
              conversation.canSend ? (
                <View style={{ gap: 8 }}>
                  <Field
                    label="Mesajın"
                    value={body}
                    onChangeText={setBody}
                    multiline
                    maxLength={2000}
                  />
                  <Button
                    title="Gönder"
                    disabled={busy || !body.trim()}
                    onPress={() =>
                      void run(async () => {
                        await api(`${path}/messages`, {
                          method: 'POST',
                          body: sendDmMessageSchema.parse({ body }),
                        });
                        setBody('');
                        await refresh();
                      })
                    }
                  />
                </View>
              ) : (
                <Txt translateText>Bu konuşmaya şu anda mesaj gönderilemiyor.</Txt>
              )
            }
          />
        </>
      )}
    </Query>
  );
}

export function NativeGroupChatPage({ group, channel }: { group: string; channel: string }) {
  const root = `/api/v1/groups/${encodeURIComponent(group)}/channels`,
    path = `${root}/${encodeURIComponent(channel)}`;
  const [body, setBody] = useState(''),
    [reply, setReply] = useState<GroupChatMessage | null>(null),
    [report, setReport] = useState<string | null>(null),
    [panel, setPanel] = useState<'channels' | 'members' | 'create' | null>(null);
  const { navigate } = useApp();
  const { busy, run } = useAction();
  return (
    <Query
      embedded
      fill
      identity={`group-channel/${group}/${channel}`}
      pollMs={15000}
      load={() => api(root, {}, groupChannelsResponseSchema.parse)}
    >
      {(info, refreshInfo) => (
        <>
          <View style={{ padding: 12 }}>
            <Txt large>
              {info.groupName} · {info.channels.find((c) => c.slug === channel)?.name ?? channel}
            </Txt>
          </View>
          <View style={[styles.row, { paddingHorizontal: 12 }]}>
            <Button secondary title="Kanallar" onPress={() => setPanel('channels')} />
            <Button
              secondary
              title={`Üyeler · ${info.members.length}`}
              onPress={() => setPanel('members')}
            />
          </View>
          <ActionSheet
            visible={panel !== null}
            title={
              panel === 'members' ? 'Üyeler' : panel === 'create' ? 'Kanal oluştur' : 'Kanallar'
            }
            onClose={() => setPanel(null)}
          >
            {panel === 'members' ? (
              info.members.map((person) => (
                <Button
                  key={person.username}
                  secondary
                  title={`${person.present ? '● ' : ''}${person.displayName} · @${person.username} · ${{ owner: 'Kurucu', admin: 'Yönetici', moderator: 'Moderatör', member: 'Üye' }[person.role]}`}
                  onPress={() => {
                    setPanel(null);
                    navigate({ name: 'profile', username: person.username });
                  }}
                />
              ))
            ) : panel === 'create' ? (
              <NativeForm
                embedded
                title="Kanal oluştur"
                fields={[
                  { name: 'slug', label: 'Kanal adı', maxLength: 32 },
                  { name: 'topic', label: 'Konu', maxLength: 240 },
                ]}
                onSubmit={async (values) => {
                  await api(root, {
                    method: 'POST',
                    body: createGroupChannelSchema.parse({
                      slug: text(values, 'slug'),
                      topic: optionalText(values, 'topic'),
                    }),
                  });
                  refreshInfo();
                  setPanel('channels');
                }}
              />
            ) : (
              <>
                {info.channels.map((item) => (
                  <Button
                    key={item.slug}
                    secondary={item.slug !== channel}
                    title={`#${item.slug}${item.unreadCount ? ` · ${item.unreadCount}` : ''}${item.status === 'archived' ? ' · Arşiv' : ''}`}
                    onPress={() => {
                      setPanel(null);
                      navigate({ name: 'groupChat', group, channel: item.slug });
                    }}
                  />
                ))}
                {info.viewerCanCreateChannel ? (
                  <Button title="Kanal oluştur" onPress={() => setPanel('create')} />
                ) : null}
              </>
            )}
          </ActionSheet>
          <LiveThread
            path={path}
            parse={groupChatMessagesResponseSchema.parse}
            read={() => api(`${path}/read`, { method: 'POST' })}
            render={(message, refresh) => (
              <Card>
                <Txt muted>
                  {message.senderUsername} ·{' '}
                  {new Date(message.createdAt).toLocaleString(dateLocale())}
                </Txt>
                {message.replyTo ? (
                  <Txt muted>
                    ↳ {message.replyTo.senderUsername}:{' '}
                    {message.replyTo.deleted ? 'Mesaj kaldırıldı.' : message.replyTo.body}
                  </Txt>
                ) : null}
                <Txt>{message.deleted ? 'Mesaj kaldırıldı.' : message.body}</Txt>
                {!message.deleted ? (
                  <View style={styles.row}>
                    <Button secondary title="Yanıtla" onPress={() => setReply(message)} />
                    {!message.mine ? (
                      <Button
                        secondary
                        title="Bildir"
                        onPress={() =>
                          setReport(report === message.publicId ? null : message.publicId)
                        }
                      />
                    ) : null}
                    {info.viewerCanModerate ? (
                      <Button
                        secondary
                        title="Kaldır"
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            await api(`${path}/messages/${message.publicId}`, { method: 'DELETE' });
                            await refresh();
                          })
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
                {report === message.publicId ? (
                  <ReportForm targetType="group_chat_message" targetPublicId={message.publicId} />
                ) : null}
              </Card>
            )}
            composer={(refresh) =>
              info.channels.find((c) => c.slug === channel)?.status === 'active' ? (
                <View style={{ gap: 8 }}>
                  {reply ? (
                    <>
                      <Txt muted>Yanıt: {reply.deleted ? 'Mesaj kaldırıldı.' : reply.body}</Txt>
                      <Button secondary title="Yanıttan vazgeç" onPress={() => setReply(null)} />
                    </>
                  ) : null}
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
                        await api(`${path}/messages`, {
                          method: 'POST',
                          body: sendGroupChatMessageSchema.parse({
                            body,
                            replyToPublicId: reply?.publicId ?? null,
                          }),
                        });
                        setBody('');
                        setReply(null);
                        await refresh();
                      })
                    }
                  />
                </View>
              ) : (
                <Txt translateText>Kanal kapalı.</Txt>
              )
            }
          />
        </>
      )}
    </Query>
  );
}
