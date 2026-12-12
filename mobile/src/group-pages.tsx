import React, { useState } from 'react';
import { View } from 'react-native';
import {
  createGroupRequestSchema,
  updateGroupRequestSchema,
  groupResponseSchema,
  type Group,
  type Post,
  type GroupMember,
} from '@sosyospark/contracts';
import * as groups from './reference-api/groups';
import { fetchMemberInterests } from './reference-api/survey';
import { Query, Pages, Tabs } from './screen-kit';
import { useApp } from './app-context';
import { NativeGroupCard } from './explore';
import { Avatar } from './remote-media';
import { NativeForm, text, optionalText, type FormSpec } from './native-form';
import { Button, Card, Field, Txt, useAction } from './ui';
import { chooseMedia, uploadMedia } from './media';
import { api } from './runtime';
import { SelectField } from './forms';
import { HostingManagement } from './hosting-pages';
import { useMessages } from './locale';

export function MyGroupsPage() {
  const { navigate } = useApp(),
    m = useMessages();
  return (
    <Pages
      identity="my-groups"
      load={async (cursor) => {
        const value = await groups.fetchMyGroups({ cursor, limit: 20 });
        return { items: value.groups, nextCursor: value.nextCursor };
      }}
      itemKey={(g) => g.publicId}
      empty={m.groups.emptyMine}
      header={
        <>
          <Txt large>{m.groups.mine}</Txt>
          <Button title={m.groups.create} onPress={() => navigate({ name: 'groupCreate' })} />
        </>
      }
      render={(group, refresh) => (
        <>
          <NativeGroupCard group={group} navigate={navigate} refresh={refresh} />
          {group.viewerCanManage ? (
            <Button
              secondary
              title={m.groups.manage}
              onPress={() => navigate({ name: 'groupManage', slug: group.slug })}
            />
          ) : null}
        </>
      )}
    />
  );
}

export function GroupEditor({ group, onSaved }: { group?: Group; onSaved?: () => void }) {
  const m = useMessages(),
    { navigate } = useApp();
  return (
    <Query embedded identity={`group-catalog/${group?.slug ?? 'new'}`} load={fetchMemberInterests}>
      {(interests) => {
        const available = interests.filter((item) => !item.groupAdminOnly);
        const categories = [
          ...new Map(
            available.map((item) => [
              item.categoryPublicId,
              { id: item.categoryPublicId, name: item.categoryName },
            ]),
          ).values(),
        ];
        const primary = group?.interests?.find((i) => !i.adminAssigned);
        const fields: FormSpec[] = [
          { name: 'name', label: m.groups.name, maxLength: 120 },
          { name: 'description', label: m.groups.description, kind: 'textarea', maxLength: 1000 },
          {
            name: 'interestCategoryPublicId',
            label: 'İlgi kategorisi',
            kind: 'select',
            options: categories,
          },
          {
            name: 'interestPublicId',
            label: 'İlgi alanı',
            kind: 'select',
            options: (values) =>
              available
                .filter((i) => i.categoryPublicId === values.interestCategoryPublicId)
                .map((i) => ({ id: i.publicId, name: i.name })),
          },
          {
            name: 'scope',
            label: m.groups.scope,
            kind: 'select',
            options: [
              { id: 'district', name: m.groups.scopeDistrict },
              { id: 'province', name: m.groups.scopeProvince },
            ],
          },
        ];
        return (
          <NativeForm
            embedded
            title={group ? m.groups.manage : m.groups.createTitle}
            fields={fields}
            initial={{
              name: group?.name ?? '',
              description: group?.description ?? '',
              scope: group?.scope ?? 'district',
              interestCategoryPublicId: group?.interestCategoryPublicId ?? '',
              interestPublicId: primary?.publicId ?? '',
            }}
            submitLabel={m.groups.save}
            onSubmit={async (values) => {
              const body = {
                name: text(values, 'name'),
                description: text(values, 'description'),
                scope: text(values, 'scope'),
                interestCategoryPublicId: text(values, 'interestCategoryPublicId'),
                interestPublicIds: [text(values, 'interestPublicId')],
              };
              const result = group
                ? await groups.updateGroup(group.slug, updateGroupRequestSchema.parse(body))
                : await groups.createGroup(createGroupRequestSchema.parse(body));
              if (onSaved) onSaved();
              else navigate({ name: 'groupManage', slug: result.slug });
            }}
          />
        );
      }}
    </Query>
  );
}

type PostRenderer = (post: Post, refresh: () => void) => React.ReactNode;
export function NativeGroupPage({
  slug,
  renderPost,
  composer,
}: {
  slug: string;
  renderPost: PostRenderer;
  composer: (group: Group, refresh: () => void) => React.ReactNode;
}) {
  const { navigate } = useApp(),
    m = useMessages(),
    { busy, run } = useAction();
  const [tab, setTab] = useState('posts');
  return (
    <Query identity={`group/${slug}`} load={() => groups.fetchGroup(slug)}>
      {(group, refresh) => (
        <>
          <NativeGroupCard group={group} navigate={navigate} refresh={refresh} />
          {group.viewerCanManage ? (
            <Button
              secondary
              title={m.groups.manage}
              onPress={() => navigate({ name: 'groupManage', slug })}
            />
          ) : null}
          {group.viewerMembership?.status === 'active' &&
          group.viewerMembership.role !== 'owner' ? (
            <Button
              secondary
              title={m.groups.leave}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await groups.leaveGroup(slug);
                  refresh();
                })
              }
            />
          ) : null}
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'posts', label: m.groups.tabPosts },
              { id: 'about', label: m.groups.tabAbout },
              { id: 'members', label: m.groups.tabMembers },
              { id: 'events', label: m.groups.tabEvents },
              { id: 'chat', label: m.groups.tabChat },
            ]}
          />
          {tab === 'about' ? (
            <Card>
              <Txt>{group.description}</Txt>
              <Txt muted>
                {group.memberCount} {m.groups.members}
              </Txt>
              {group.spokespersons.map((p) => (
                <Button
                  key={p.username}
                  secondary
                  title={`${p.displayName} · ${m.groups.spokespersonRole}`}
                  onPress={() => navigate({ name: 'profile', username: p.username })}
                />
              ))}
            </Card>
          ) : null}
          {tab === 'posts' ? (
            <>
              {group.viewerMembership?.status === 'active' ? composer(group, refresh) : null}
              <GroupPostList slug={slug} renderPost={renderPost} />
            </>
          ) : null}
          {tab === 'members' ? (
            <Query
              embedded
              identity={`${slug}/members`}
              load={() => groups.fetchGroupMembers(slug)}
            >
              {(members) =>
                members.length ? (
                  members.map((member) => <MemberCard key={member.username} member={member} />)
                ) : (
                  <Card>
                    <Txt muted translateText>
                      Henüz bir üye yok.
                    </Txt>
                  </Card>
                )
              }
            </Query>
          ) : null}
          {tab === 'events' ? <GroupEvents slug={slug} /> : null}
          {tab === 'chat' ? <GroupChannelList slug={slug} /> : null}
        </>
      )}
    </Query>
  );
}

function GroupPostList({ slug, renderPost }: { slug: string; renderPost: PostRenderer }) {
  return (
    <Pages
      embedded
      identity={`${slug}/posts`}
      load={async (cursor) => {
        const data = await groups.fetchGroupPosts(slug, cursor);
        return { items: data.posts, nextCursor: data.nextCursor };
      }}
      itemKey={(post) => post.publicId}
      empty="Henüz bir paylaşım yok."
      render={renderPost}
    />
  );
}
function MemberCard({ member, children }: React.PropsWithChildren<{ member: GroupMember }>) {
  const { navigate } = useApp(),
    m = useMessages();
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Avatar uri={member.avatarUrl} name={member.displayName} />
        <View>
          <Txt>{member.displayName}</Txt>
          <Txt muted>
            {m.groups.roleLabels[member.role as keyof typeof m.groups.roleLabels] ?? member.role}
          </Txt>
        </View>
      </View>
      <Button
        secondary
        title="Profili gör"
        onPress={() => navigate({ name: 'profile', username: member.username })}
      />
      {children}
    </Card>
  );
}
function GroupEvents({ slug }: { slug: string }) {
  const { navigate } = useApp();
  return (
    <Query embedded identity={`${slug}/events`} load={() => groups.fetchGroupManagedEvents(slug)}>
      {(events) =>
        events.length ? (
          events.map((event) => (
            <Card key={event.publicId}>
              <Txt large>{event.title}</Txt>
              <Button
                secondary
                title="Etkinliği aç"
                onPress={() => navigate({ name: 'event', slug: event.slug })}
              />
            </Card>
          ))
        ) : (
          <Card>
            <Txt muted translateText>
              Henüz etkinlik yok.
            </Txt>
          </Card>
        )
      }
    </Query>
  );
}
export function GroupChannelList({ slug }: { slug: string }) {
  const { navigate } = useApp();
  return (
    <Query
      embedded
      identity={`${slug}/channels`}
      load={async () =>
        await api(
          `/api/v1/groups/${encodeURIComponent(slug)}/channels`,
          {},
          (await import('@sosyospark/contracts')).groupChannelsResponseSchema.parse,
        )
      }
    >
      {(value) =>
        value.channels.map((channel) => (
          <Card key={channel.slug}>
            <Txt large>{channel.name}</Txt>
            <Txt muted>{channel.topic}</Txt>
            <Txt>{channel.lastMessagePreview}</Txt>
            <Button
              title={`Sohbeti aç${channel.unreadCount ? ` · ${channel.unreadCount}` : ''}`}
              onPress={() => navigate({ name: 'groupChat', group: slug, channel: channel.slug })}
            />
          </Card>
        ))
      }
    </Query>
  );
}

export function GroupManagePage({ slug, renderPost }: { slug: string; renderPost: PostRenderer }) {
  const { navigate } = useApp(),
    m = useMessages(),
    { busy, run } = useAction();
  const [section, setSection] = useState('general'),
    [filter, setFilter] = useState<'all' | 'banned'>('all'),
    [search, setSearch] = useState('');
  return (
    <Query identity={`group-manage/${slug}`} load={() => groups.fetchGroup(slug)}>
      {(group, refresh) =>
        !group.viewerCanManage ? (
          <Card>
            <Txt translateText>Bu grubu yönetme yetkin bulunmuyor.</Txt>
          </Card>
        ) : (
          <>
            <Txt large>{group.name}</Txt>
            <Tabs
              value={section}
              onChange={setSection}
              items={[
                { id: 'general', label: m.groups.manageGeneral },
                { id: 'appearance', label: m.groups.manageAppearance },
                { id: 'members', label: m.groups.manageMembers },
                { id: 'posts', label: m.groups.posts },
                { id: 'comments', label: m.groups.comments },
                { id: 'channels', label: m.groups.tabChat },
                { id: 'events', label: m.groups.tabEvents },
                { id: 'moderation', label: 'Moderasyon' },
              ]}
            />
            {section === 'general' ? (
              <>
                <Card>
                  <Txt>Durum: {group.status}</Txt>
                  {group.rejectionReason ? <Txt>{group.rejectionReason}</Txt> : null}
                  {group.viewerCanSubmit ? (
                    <Button
                      title={m.groups.submit}
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await groups.submitGroup(slug);
                          refresh();
                        })
                      }
                    />
                  ) : null}
                  <Button
                    secondary
                    title="Grubu gör"
                    onPress={() => navigate({ name: 'group', slug })}
                  />
                </Card>
                {group.viewerCanEdit ? <GroupEditor group={group} onSaved={refresh} /> : null}
              </>
            ) : null}
            {section === 'appearance' && group.viewerCanEdit ? (
              <Card>
                {(['avatar', 'cover'] as const).map((kind) => (
                  <View key={kind} style={{ gap: 8 }}>
                    <Button
                      secondary
                      title={
                        kind === 'avatar'
                          ? 'Grup fotoğrafını değiştir'
                          : 'Kapak fotoğrafını değiştir'
                      }
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          const asset = await chooseMedia(false);
                          if (asset) {
                            await uploadMedia(
                              `/api/v1/groups/${encodeURIComponent(slug)}/${kind}`,
                              asset,
                              groupResponseSchema.parse,
                            );
                            refresh();
                          }
                        })
                      }
                    />
                    <Button
                      secondary
                      title={
                        kind === 'avatar' ? 'Grup fotoğrafını kaldır' : 'Kapak fotoğrafını kaldır'
                      }
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await groups.clearGroupImage(slug, kind);
                          refresh();
                        })
                      }
                    />
                  </View>
                ))}
              </Card>
            ) : null}
            {section === 'members' && group.viewerCanManageMembers ? (
              <>
                <Tabs
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { id: 'all', label: 'Üyeler' },
                    { id: 'banned', label: 'Yasaklılar' },
                  ]}
                />
                <Field label="Üye ara" value={search} onChangeText={setSearch} />
                <Query
                  embedded
                  identity={`${slug}/manage/members/${filter}/${search}`}
                  load={() =>
                    groups.fetchGroupMembers(slug, { filter, q: search.trim() || undefined })
                  }
                >
                  {(members, reload) =>
                    members.map((member) => (
                      <MemberCard key={member.username} member={member}>
                        {member.role !== 'owner' ? (
                          <NativeForm
                            embedded
                            title="Üye yetkisi"
                            fields={[
                              {
                                name: 'role',
                                label: 'Rol',
                                kind: 'select',
                                options: [
                                  { id: 'member', name: 'Üye' },
                                  { id: 'moderator', name: 'Moderatör' },
                                  { id: 'admin', name: 'Grup yöneticisi' },
                                ],
                              },
                            ]}
                            initial={{ role: member.role }}
                            onSubmit={async (v) => {
                              await groups.changeGroupMemberRole(slug, member.username, {
                                role: text(v, 'role') as 'member' | 'moderator' | 'admin',
                              });
                              reload();
                            }}
                          />
                        ) : null}
                        {member.status === 'banned' ? (
                          <Button
                            secondary
                            title="Yasağı kaldır"
                            disabled={busy}
                            onPress={() =>
                              void run(async () => {
                                await groups.unbanGroupMember(slug, member.username);
                                reload();
                              })
                            }
                          />
                        ) : member.role !== 'owner' ? (
                          <>
                            <Button
                              secondary
                              title="Gruptan çıkar"
                              disabled={busy}
                              onPress={() =>
                                void run(async () => {
                                  await groups.removeGroupMember(slug, member.username);
                                  reload();
                                })
                              }
                            />
                            <NativeForm
                              embedded
                              title="Üyeyi yasakla"
                              fields={[
                                { name: 'reason', label: 'Gerekçe', kind: 'textarea' },
                                { name: 'temporary', label: 'Süreli yasak', kind: 'check' },
                                {
                                  name: 'expiresAt',
                                  label: 'Yasağın bitişi',
                                  kind: 'datetime',
                                  visible: (v) => v.temporary === true,
                                },
                              ]}
                              initial={{
                                expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
                              }}
                              onSubmit={async (v) => {
                                await groups.banGroupMember(slug, member.username, {
                                  ...(text(v, 'reason') ? { reason: text(v, 'reason') } : {}),
                                  ...(v.temporary ? { expiresAt: text(v, 'expiresAt') } : {}),
                                });
                                reload();
                              }}
                            />
                          </>
                        ) : null}
                      </MemberCard>
                    ))
                  }
                </Query>
              </>
            ) : null}
            {section === 'posts' ? (
              <GroupPostList
                slug={slug}
                renderPost={(post, reload) => (
                  <>
                    {renderPost(post, reload)}
                    {group.viewerCanModeratePosts ? (
                      <Button
                        secondary
                        title="Gönderiyi gizle"
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            await groups.hideGroupPost(slug, post.publicId);
                            reload();
                          })
                        }
                      />
                    ) : null}
                  </>
                )}
              />
            ) : null}
            {section === 'comments' && group.viewerCanModeratePosts ? (
              <Query
                embedded
                identity={`${slug}/comments`}
                load={() => groups.fetchGroupManagedComments(slug)}
              >
                {(comments, reload) =>
                  comments.map((comment) => (
                    <Card key={comment.publicId}>
                      <Txt>{comment.body}</Txt>
                      <Button
                        secondary
                        title="Yorumu gizle"
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            await groups.hideGroupComment(slug, comment.publicId);
                            reload();
                          })
                        }
                      />
                    </Card>
                  ))
                }
              </Query>
            ) : null}
            {section === 'channels' ? <ChannelManager slug={slug} /> : null}
            {section === 'events' ? (
              <>
                <GroupEvents slug={slug} />
                <HostingManagement groupSlug={slug} />
                <Button
                  title="Etkinlik oluştur"
                  onPress={() => navigate({ name: 'eventCreate' })}
                />
              </>
            ) : null}
            {section === 'moderation' ? (
              <Query
                embedded
                identity={`${slug}/moderation`}
                load={() => groups.fetchGroupModeration(slug)}
              >
                {(data) => (
                  <Card>
                    <Txt translateText>Moderasyon kayıtları</Txt>
                    <Txt>{data.actions.length} işlem</Txt>
                    {data.actions.map((action, index) => (
                      <View key={`${action.createdAt}/${index}`}>
                        <Txt>{action.action}</Txt>
                        <Txt muted>{action.reason}</Txt>
                      </View>
                    ))}
                  </Card>
                )}
              </Query>
            ) : null}
          </>
        )
      }
    </Query>
  );
}
function ChannelManager({ slug }: { slug: string }) {
  const { busy, run } = useAction();
  return (
    <Query
      embedded
      identity={`${slug}/manage/channels`}
      load={async () =>
        api(
          `/api/v1/groups/${encodeURIComponent(slug)}/channels`,
          {},
          (await import('@sosyospark/contracts')).groupChannelsResponseSchema.parse,
        )
      }
    >
      {(data, refresh) => (
        <>
          {data.channels.map((channel) => (
            <Card key={channel.slug}>
              <Txt>{channel.name}</Txt>
              <Txt muted>{channel.topic}</Txt>
              <NativeForm
                embedded
                title="Kanal konusu"
                fields={[{ name: 'topic', label: 'Konu', maxLength: 240 }]}
                initial={{ topic: channel.topic ?? '' }}
                onSubmit={async (v) => {
                  await api(
                    `/api/v1/groups/${encodeURIComponent(slug)}/channels/${encodeURIComponent(channel.slug)}`,
                    { method: 'PATCH', body: { topic: optionalText(v, 'topic') } },
                  );
                  refresh();
                }}
              />
              {!channel.isDefault && data.viewerCanCreateChannel ? (
                <Button
                  secondary
                  title={channel.status === 'active' ? 'Kanalı kapat' : 'Kanalı aç'}
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      await api(
                        `/api/v1/groups/${encodeURIComponent(slug)}/channels/${encodeURIComponent(channel.slug)}`,
                        {
                          method: 'PATCH',
                          body: { status: channel.status === 'active' ? 'archived' : 'active' },
                        },
                      );
                      refresh();
                    })
                  }
                />
              ) : null}
            </Card>
          ))}
          {data.viewerCanCreateChannel ? (
            <NativeForm
              embedded
              title="Kanal oluştur"
              fields={[
                { name: 'slug', label: 'Kanal adı', maxLength: 32 },
                { name: 'topic', label: 'Konu', maxLength: 240 },
              ]}
              onSubmit={async (v) => {
                await api(`/api/v1/groups/${encodeURIComponent(slug)}/channels`, {
                  method: 'POST',
                  body: { slug: text(v, 'slug'), topic: optionalText(v, 'topic') },
                });
                refresh();
              }}
            />
          ) : null}
        </>
      )}
    </Query>
  );
}

export function GroupsPage() {
  const { navigate } = useApp(),
    m = useMessages();
  const [category, setCategory] = useState(''),
    [recommended, setRecommended] = useState(false);
  return (
    <Pages
      identity={`groups/${category}/${recommended}`}
      load={async (cursor) => {
        const data = await groups.fetchGroups({
          limit: 20,
          cursor,
          ...(category ? { category } : {}),
          ...(recommended ? { recommended: true } : {}),
        });
        return { items: data.groups, nextCursor: data.nextCursor };
      }}
      itemKey={(group) => group.publicId}
      empty={m.groups.empty}
      header={
        <>
          <Txt large>{m.groups.title}</Txt>
          <Button secondary title={m.groups.mine} onPress={() => navigate({ name: 'myGroups' })} />
          <Button title={m.groups.create} onPress={() => navigate({ name: 'groupCreate' })} />
          <Button
            secondary={!recommended}
            title="Sana önerilenler"
            onPress={() => setRecommended(!recommended)}
          />
          <Query embedded identity="group-categories" load={groups.fetchGroupCategories}>
            {(items) => (
              <SelectField
                label="Kategori"
                value={category}
                onChange={setCategory}
                options={[
                  { id: '', name: 'Tümü' },
                  ...items.map((item) => ({ id: item.slug, name: item.nameKey })),
                ]}
              />
            )}
          </Query>
        </>
      }
      render={(group, refresh) => (
        <NativeGroupCard group={group} navigate={navigate} refresh={refresh} />
      )}
    />
  );
}
