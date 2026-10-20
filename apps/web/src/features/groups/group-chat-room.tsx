'use client';

import { acquireRealtimeStream } from '../messages/realtime-stream';

import type { GroupChatMember, GroupChatMessage } from '@sosyospark/contracts';
import { Button, Dialog, Drawer, StatusDot } from '@sosyospark/ui';
import Link from 'next/link';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  IconArrowLeft,
  IconClose,
  IconEdit,
  IconHash,
  IconPlus,
  IconSend,
  IconSmile,
  IconTrash,
  IconUsers,
} from '../../components/icons';
import { SOCIAL_EMOJIS } from '../../components/emoji-options';
import { InlineAlert, UserAvatar } from '../../components/ui';
import { ChatRulesHint } from '../chat/chat-rules-hint';
import {
  CHAT_COOLDOWN_SECONDS,
  ChatApiError,
  chatSafetyMessage,
  clientChatCooldownRemaining,
  startClientChatCooldown,
} from '../chat/chat-safety';
import { useChatCooldownRemaining } from '../chat/use-chat-cooldown';
import { groupChatPath, groupPath, publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import {
  createGroupChannel,
  fetchGroupChannels,
  fetchGroupChatMessages,
  markGroupChannelRead,
  moderateGroupChatMessage,
  sendGroupChatMessage,
  updateGroupChannelTopic,
} from './group-chat-api';

const ROLE_ORDER = ['owner', 'admin', 'moderator', 'member'] as const;
const GROUP_WINDOW_MS = 8 * 60 * 1000;
const COMPOSER_MAX_PX = 132;

const copy = {
  tr: {
    back: 'Grup',
    channels: 'Kanallar',
    members: 'Üyeler',
    placeholder: 'Mesaj yaz…',
    send: 'Gönder',
    topic: 'Konu',
    saveTopic: 'Kaydet',
    editTopic: 'Konuyu düzenle',
    newChannel: 'Kanal oluştur',
    channelName: 'Kanal adı',
    channelHint: 'ör. etkinlik veya duyuru',
    create: 'Oluştur',
    cancel: 'Vazgeç',
    close: 'Kapat',
    empty: 'Bu kanal henüz sessiz. İlk mesajı sen yaz.',
    deleted: 'mesaj silindi',
    deleteMessage: 'Mesajı sil',
    reply: 'Yanıtla',
    replyingTo: 'Yanıtlanan mesaj',
    cancelReply: 'Yanıtlamayı iptal et',
    forbidden: 'Bu grubun sohbetine erişemezsiniz.',
    error: 'Sohbet yüklenemedi.',
    present: 'çevrimiçi',
    away: 'çevrimdışı',
    openChannels: 'Kanalları aç',
    openMembers: 'Üyeleri aç',
    emoji: 'Emoji',
    memberCount: (count: number) => `${count} üye`,
  },
  en: {
    back: 'Group',
    channels: 'Channels',
    members: 'Members',
    placeholder: 'Write a message…',
    send: 'Send',
    topic: 'Topic',
    saveTopic: 'Save',
    editTopic: 'Edit topic',
    newChannel: 'Create channel',
    channelName: 'Channel name',
    channelHint: 'e.g. events or announce',
    create: 'Create',
    cancel: 'Cancel',
    close: 'Close',
    empty: 'This channel is quiet. Write the first message.',
    deleted: 'message deleted',
    deleteMessage: 'Delete message',
    reply: 'Reply',
    replyingTo: 'Replying to',
    cancelReply: 'Cancel reply',
    forbidden: 'You cannot access this group chat.',
    error: 'Chat could not be loaded.',
    present: 'online',
    away: 'offline',
    openChannels: 'Open channels',
    openMembers: 'Open members',
    emoji: 'Emoji',
    memberCount: (count: number) => `${count} members`,
  },
  de: {
    back: 'Gruppe',
    channels: 'Kanäle',
    members: 'Mitglieder',
    placeholder: 'Nachricht schreiben…',
    send: 'Senden',
    topic: 'Thema',
    saveTopic: 'Speichern',
    editTopic: 'Thema bearbeiten',
    newChannel: 'Kanal erstellen',
    channelName: 'Kanalname',
    channelHint: 'z. B. events oder news',
    create: 'Erstellen',
    cancel: 'Abbrechen',
    close: 'Schließen',
    empty: 'Dieser Kanal ist still. Schreib die erste Nachricht.',
    deleted: 'Nachricht gelöscht',
    deleteMessage: 'Nachricht löschen',
    reply: 'Antworten',
    replyingTo: 'Antwort auf',
    cancelReply: 'Antwort abbrechen',
    forbidden: 'Du kannst diesen Gruppenchat nicht öffnen.',
    error: 'Chat konnte nicht geladen werden.',
    present: 'online',
    away: 'offline',
    openChannels: 'Kanäle öffnen',
    openMembers: 'Mitglieder öffnen',
    emoji: 'Emoji',
    memberCount: (count: number) => `${count} Mitglieder`,
  },
} as const;

const roleLabel = {
  tr: { owner: 'Kurucu', admin: 'Yönetici', moderator: 'Mod', member: 'Üye' },
  en: { owner: 'Owner', admin: 'Admin', moderator: 'Mod', member: 'Member' },
  de: { owner: 'Inhaber', admin: 'Admin', moderator: 'Mod', member: 'Mitglied' },
} as const;

const roleGroupLabel = {
  tr: { owner: 'Kurucu', admin: 'Yöneticiler', moderator: 'Moderatörler', member: 'Üyeler' },
  en: { owner: 'Owner', admin: 'Admins', moderator: 'Moderators', member: 'Members' },
  de: { owner: 'Inhaber', admin: 'Admins', moderator: 'Moderatoren', member: 'Mitglieder' },
} as const;

type RoleKey = (typeof ROLE_ORDER)[number];

function nickTone(username: string): number {
  let hash = 0;
  for (const char of username) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return hash % 6;
}

function formatTime(locale: Locale, value: string): string {
  return new Date(value).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function groupedMembers(members: GroupChatMember[]) {
  return ROLE_ORDER.map((role) => ({
    role,
    items: members.filter((member) => member.role === role),
  })).filter((group) => group.items.length > 0);
}

function isContinuation(current: GroupChatMessage, previous: GroupChatMessage | undefined) {
  if (!previous || current.deleted || previous.deleted) return false;
  if (previous.senderUsername !== current.senderUsername) return false;
  return (
    new Date(current.createdAt).getTime() - new Date(previous.createdAt).getTime() < GROUP_WINDOW_MS
  );
}

function resizeComposer(node: HTMLTextAreaElement | null) {
  if (!node) return;
  node.style.height = 'auto';
  node.style.height = `${Math.min(node.scrollHeight, COMPOSER_MAX_PX)}px`;
}

function useKeyboardInset(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = ref.current;
    const viewport = window.visualViewport;
    if (!node || !viewport) return undefined;

    const sync = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      node.style.setProperty('--irc-keyboard', `${inset}px`);
      if (inset > 80) node.dataset.keyboard = 'open';
      else delete node.dataset.keyboard;
    };

    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, [ref]);
}

function ChannelList({
  locale,
  slug,
  channelSlug,
  channels,
  canCreate,
  onSelect,
  onCreate,
}: {
  locale: Locale;
  slug: string;
  channelSlug: string;
  channels: { slug: string; topic: string | null; unreadCount: number }[];
  canCreate: boolean;
  onSelect: () => void;
  onCreate: () => void;
}) {
  const t = copy[locale];
  return (
    <div className="irc-channels">
      <div className="irc-channels__head">
        <p className="irc-kicker">{t.channels}</p>
        {canCreate ? (
          <button
            type="button"
            className="irc-iconbtn"
            onClick={onCreate}
            aria-label={t.newChannel}
          >
            <IconPlus size={16} />
          </button>
        ) : null}
      </div>
      <ul className="irc-channels__list">
        {channels.map((channel) => (
          <li key={channel.slug}>
            <Link
              className={channel.slug === channelSlug ? 'is-active' : undefined}
              href={groupChatPath(locale, slug, channel.slug)}
              onClick={onSelect}
            >
              <span>#{channel.slug}</span>
              {channel.unreadCount > 0 ? <em>{channel.unreadCount}</em> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MemberList({ locale, members }: { locale: Locale; members: GroupChatMember[] }) {
  const t = copy[locale];
  const roles = roleLabel[locale];
  const groups = roleGroupLabel[locale];
  return (
    <div className="irc-members">
      <p className="irc-kicker">{t.members}</p>
      {groupedMembers(members).map((group) => (
        <section key={group.role} className="irc-members__group">
          <h3>{groups[group.role as RoleKey]}</h3>
          <ul>
            {group.items.map((member) => (
              <li key={member.username}>
                <UserAvatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  size="2xs"
                  href={publicUserPath(locale, member.username)}
                />
                <span className="irc-members__meta">
                  <Link href={publicUserPath(locale, member.username)}>@{member.username}</Link>
                  <small>{roles[member.role]}</small>
                </span>
                <StatusDot
                  tone={member.present ? 'success' : 'neutral'}
                  label={member.present ? t.present : t.away}
                  showLabel={false}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function focusComposer(node: HTMLTextAreaElement | null) {
  if (!node) return;
  node.focus({ preventScroll: true });
  const end = node.value.length;
  try {
    node.setSelectionRange(end, end);
  } catch {
    /* jsdom and some mobile webviews reject selection on an empty control */
  }
  resizeComposer(node);
}

function isWideViewport() {
  return Boolean(window.matchMedia?.('(min-width: 768px)')?.matches);
}

const ChatComposer = memo(function ChatComposer({
  locale,
  channelKey,
  placeholder,
  sendLabel,
  emojiLabel,
  reply,
  replyLabel,
  cancelReplyLabel,
  deletedLabel,
  onCancelReply,
  onSend,
}: {
  locale: Locale;
  channelKey: string;
  placeholder: string;
  sendLabel: string;
  emojiLabel: string;
  reply: GroupChatMessage | null;
  replyLabel: string;
  cancelReplyLabel: string;
  deletedLabel: string;
  onCancelReply: () => void;
  onSend: (body: string, replyToPublicId?: string) => Promise<void>;
}) {
  const formId = useId();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingRef = useRef(false);
  const valueRef = useRef('');
  const [value, setValue] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const remaining = useChatCooldownRemaining();
  valueRef.current = value;

  useEffect(() => {
    setValue('');
    setEmojiOpen(false);
    setNotice(null);
    sendingRef.current = false;
    if (isWideViewport()) focusComposer(inputRef.current);
  }, [channelKey]);

  useEffect(() => {
    resizeComposer(inputRef.current);
  }, [value]);

  const startCooldown = useCallback((seconds: number) => {
    startClientChatCooldown(seconds);
  }, []);

  const send = useCallback(async () => {
    const node = inputRef.current;
    const text = (node?.value ?? valueRef.current).trim();
    if (sendingRef.current || !text) return;
    const left = clientChatCooldownRemaining();
    if (left > 0) {
      setNotice(chatSafetyMessage(locale, 'CHAT_COOLDOWN', left));
      focusComposer(node);
      return;
    }
    sendingRef.current = true;
    setNotice(null);
    try {
      await onSend(text, reply?.publicId);
      setValue('');
      setEmojiOpen(false);
      startCooldown(CHAT_COOLDOWN_SECONDS);
    } catch (error) {
      if (error instanceof ChatApiError) {
        if (error.code === 'CHAT_COOLDOWN') {
          startCooldown(error.retryAfterSeconds ?? CHAT_COOLDOWN_SECONDS);
        }
        setNotice(chatSafetyMessage(locale, error.code, error.retryAfterSeconds));
      } else {
        setNotice(chatSafetyMessage(locale, 'CHAT_REQUEST_FAILED'));
      }
    } finally {
      sendingRef.current = false;
      focusComposer(inputRef.current);
    }
  }, [locale, onSend, reply?.publicId, startCooldown]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
    if (event.key === 'Escape') setEmojiOpen(false);
  }

  function insertEmoji(emoji: string) {
    setValue((current) => `${current}${emoji}`);
    setEmojiOpen(false);
    focusComposer(inputRef.current);
  }

  return (
    <form
      className="irc__composer"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      {reply ? (
        <div className="irc__reply-compose">
          <div>
            <strong>
              {replyLabel} · @{reply.senderUsername}
            </strong>
            <span>{reply.deleted ? deletedLabel : reply.body}</span>
          </div>
          <button
            type="button"
            className="irc-iconbtn"
            aria-label={cancelReplyLabel}
            onClick={onCancelReply}
          >
            <IconClose size={16} />
          </button>
        </div>
      ) : null}
      <div className="irc__composer-tools">
        <button
          type="button"
          className="irc-iconbtn"
          aria-expanded={emojiOpen}
          aria-controls={`${formId}-emoji`}
          aria-label={emojiLabel}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setEmojiOpen((open) => !open)}
        >
          <IconSmile size={18} />
        </button>
        {emojiOpen ? (
          <div id={`${formId}-emoji`} className="irc-emoji" role="listbox" aria-label={emojiLabel}>
            {SOCIAL_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insertEmoji(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <label className="ss-sr-only" htmlFor={`${formId}-body`}>
        {placeholder}
      </label>
      <textarea
        id={`${formId}-body`}
        ref={inputRef}
        className="irc__input"
        value={value}
        rows={1}
        maxLength={2000}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className="irc-iconbtn irc-iconbtn--send"
        disabled={!value.trim() || remaining > 0}
        aria-label={remaining > 0 ? `${remaining} sn` : sendLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void send()}
      >
        {remaining > 0 ? (
          <span className="irc__cooldown">{remaining} sn</span>
        ) : (
          <IconSend size={18} />
        )}
      </button>
      <div className="irc__composer-meta">
        <ChatRulesHint locale={locale} />
        {notice ? <p className="irc__notice">{notice}</p> : null}
      </div>
    </form>
  );
});

function RoomDialog({
  open,
  title,
  closeLabel,
  children,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  closeLabel: string;
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} closeLabel={closeLabel}>
      {children}
    </Dialog>
  );
}

export function GroupChatRoomPage({
  locale,
  slug,
  channelSlug = 'genel',
}: {
  locale: Locale;
  slug: string;
  channelSlug?: string;
}) {
  const t = copy[locale];
  const formId = useId();
  const roomRef = useRef<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [channels, setChannels] = useState<
    { slug: string; topic: string | null; unreadCount: number }[]
  >([]);
  const [members, setMembers] = useState<GroupChatMember[]>([]);
  const [canCreate, setCanCreate] = useState(false);
  const [canModerate, setCanModerate] = useState(false);
  const [topic, setTopic] = useState('');
  const [topicDraft, setTopicDraft] = useState('');
  const [items, setItems] = useState<GroupChatMessage[]>([]);
  const [newSlug, setNewSlug] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [channelOpen, setChannelOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [topicOpen, setTopicOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<GroupChatMessage | null>(null);
  const [messageActionsId, setMessageActionsId] = useState<string | null>(null);

  useKeyboardInset(roomRef);

  const loadRoom = useCallback(async () => {
    try {
      const room = await fetchGroupChannels(slug);
      setGroupName(room.groupName);
      setChannels(room.channels);
      setMembers(room.members);
      setCanCreate(room.viewerCanCreateChannel);
      setCanModerate(room.viewerCanModerate);
      const current = room.channels.find((channel) => channel.slug === channelSlug);
      setTopic(current?.topic ?? '');
      setTopicDraft(current?.topic ?? '');
      setForbidden(false);
    } catch {
      setForbidden(true);
      setError(t.forbidden);
    }
  }, [channelSlug, slug, t.forbidden]);

  const loadMessages = useCallback(async () => {
    try {
      const page = await fetchGroupChatMessages(slug, channelSlug);
      setItems(page.messages);
      await markGroupChannelRead(slug, channelSlug).catch(() => undefined);
    } catch {
      setError(t.error);
    }
  }, [channelSlug, slug, t.error]);

  useEffect(() => {
    setReplyingTo(null);
    setMessageActionsId(null);
    void loadRoom();
    void loadMessages();
  }, [loadMessages, loadRoom]);

  useEffect(() => {
    const node = scroller.current;
    if (!node || typeof node.scrollTo !== 'function') return;
    node.scrollTo({ top: node.scrollHeight });
  }, [items.length]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const stream = acquireRealtimeStream();
    const onCreated = (event: Event) => {
      const payload = (event as MessageEvent).data;
      try {
        const data = JSON.parse(String(payload)) as {
          groupSlug?: string;
          channelSlug?: string;
          message?: GroupChatMessage;
        };
        if (data.groupSlug !== slug || data.channelSlug !== channelSlug || !data.message) return;
        setItems((current) => {
          const existing = current.findIndex((item) => item.publicId === data.message!.publicId);
          if (existing >= 0) {
            const next = [...current];
            next[existing] = { ...data.message!, mine: current[existing]!.mine };
            return next;
          }
          return [...current, data.message!];
        });
        void markGroupChannelRead(slug, channelSlug).catch(() => undefined);
      } catch {
        void loadMessages();
      }
    };
    stream.addEventListener('group_chat.message.created', onCreated);
    return () => stream.close();
  }, [channelSlug, loadMessages, slug]);

  const sendMessage = useCallback(
    async (text: string, replyToPublicId?: string) => {
      setError(null);
      try {
        const message = replyToPublicId
          ? await sendGroupChatMessage(slug, channelSlug, text, replyToPublicId)
          : await sendGroupChatMessage(slug, channelSlug, text);
        startClientChatCooldown(CHAT_COOLDOWN_SECONDS);
        setItems((current) =>
          current.some((item) => item.publicId === message.publicId)
            ? current
            : [...current, message],
        );
        setReplyingTo(null);
      } catch (error) {
        if (error instanceof ChatApiError) throw error;
        setError(t.error);
        throw error;
      }
    },
    [channelSlug, slug, t.error],
  );

  async function createChannel(event: FormEvent) {
    event.preventDefault();
    if (!newSlug.trim()) return;
    try {
      await createGroupChannel(slug, newSlug.trim().toLowerCase(), newTopic.trim() || null);
      setNewSlug('');
      setNewTopic('');
      setCreateOpen(false);
      await loadRoom();
    } catch {
      setError(t.error);
    }
  }

  async function saveTopic(event: FormEvent) {
    event.preventDefault();
    try {
      await updateGroupChannelTopic(slug, channelSlug, topicDraft.trim() || null);
      setTopic(topicDraft.trim());
      setTopicOpen(false);
    } catch {
      setError(t.error);
    }
  }

  function openCreate() {
    setCreateOpen(true);
    setChannelOpen(false);
  }

  if (forbidden) {
    return (
      <div className="ss-page">
        <div className="irc-empty irc-empty--page">
          <p>{t.forbidden}</p>
          <Link className="ss-button ss-button--secondary" href={groupPath(locale, slug)}>
            {t.back}
          </Link>
        </div>
      </div>
    );
  }

  const channelList = (
    <ChannelList
      locale={locale}
      slug={slug}
      channelSlug={channelSlug}
      channels={channels}
      canCreate={canCreate}
      onSelect={() => setChannelOpen(false)}
      onCreate={openCreate}
    />
  );

  const memberList = <MemberList locale={locale} members={members} />;

  return (
    <div className="irc" ref={roomRef}>
      <aside className="irc__rail irc__rail--channels" aria-label={t.channels}>
        <div className="irc-channels__brand">
          <Link href={groupPath(locale, slug)}>{groupName || t.back}</Link>
        </div>
        {channelList}
      </aside>

      <section className="irc__main">
        <header className="irc__header">
          <div className="irc__header-row">
            <Link
              className="irc-iconbtn irc-iconbtn--back"
              href={groupPath(locale, slug)}
              aria-label={t.back}
            >
              <IconArrowLeft size={18} />
            </Link>
            <button
              type="button"
              className="irc-iconbtn irc-iconbtn--channels"
              onClick={() => {
                setMemberOpen(false);
                setChannelOpen(true);
              }}
              aria-label={t.openChannels}
            >
              <IconHash size={18} />
            </button>
            <UserAvatar name={groupName || slug} size="2xs" />
            <div className="irc__title">
              <strong>{groupName}</strong>
              <span>#{channelSlug}</span>
            </div>
            <button
              type="button"
              className="irc-iconbtn irc-iconbtn--members"
              onClick={() => {
                setChannelOpen(false);
                setMemberOpen(true);
              }}
              aria-label={t.openMembers}
            >
              <IconUsers size={18} />
              <em>{members.length}</em>
            </button>
            {canModerate ? (
              <button
                type="button"
                className="irc-iconbtn irc-iconbtn--topic"
                onClick={() => {
                  setTopicDraft(topic);
                  setTopicOpen(true);
                }}
                aria-label={t.editTopic}
              >
                <IconEdit size={16} />
              </button>
            ) : null}
          </div>
          <p className="irc__topic">{topic || t.memberCount(members.length)}</p>
        </header>

        {error ? <InlineAlert>{error}</InlineAlert> : null}

        <div className="irc__log" ref={scroller}>
          {items.length === 0 ? (
            <p className="irc-empty">{t.empty}</p>
          ) : (
            <ol className="irc__lines">
              {items.map((item, index) => {
                const continued = isContinuation(item, items[index - 1]);
                return (
                  <li
                    key={item.publicId}
                    id={`group-message-${item.publicId}`}
                    className={[
                      continued ? 'is-cont' : '',
                      item.deleted ? 'is-deleted' : '',
                      item.mine ? 'is-mine' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {continued ? (
                      <span className="irc__avatar-slot" aria-hidden="true" />
                    ) : (
                      <UserAvatar name={item.senderUsername} size="2xs" />
                    )}
                    <time dateTime={item.createdAt}>{formatTime(locale, item.createdAt)}</time>
                    <p>
                      {item.replyTo ? (
                        <button
                          type="button"
                          className="irc__reply-quote"
                          onClick={() =>
                            document
                              .getElementById(`group-message-${item.replyTo!.publicId}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          }
                        >
                          <strong>@{item.replyTo.senderUsername}</strong>
                          <span>{item.replyTo.deleted ? t.deleted : item.replyTo.body}</span>
                        </button>
                      ) : null}
                      {continued ? null : (
                        <Link
                          className={`irc__nick irc__nick--${nickTone(item.senderUsername)}`}
                          href={publicUserPath(locale, item.senderUsername)}
                        >
                          @{item.senderUsername}
                        </Link>
                      )}
                      {item.deleted ? (
                        <span className="irc__body">{t.deleted}</span>
                      ) : (
                        <button
                          type="button"
                          className="irc__body irc__body--interactive"
                          aria-expanded={messageActionsId === item.publicId}
                          aria-controls={
                            messageActionsId === item.publicId
                              ? `group-message-actions-${item.publicId}`
                              : undefined
                          }
                          onClick={() =>
                            setMessageActionsId((current) =>
                              current === item.publicId ? null : item.publicId,
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') setMessageActionsId(null);
                          }}
                        >
                          {item.body}
                        </button>
                      )}
                    </p>
                    {!item.deleted && messageActionsId === item.publicId ? (
                      <button
                        id={`group-message-actions-${item.publicId}`}
                        type="button"
                        className="irc__reply-action is-visible"
                        aria-label={`${t.reply}: @${item.senderUsername}`}
                        onClick={() => {
                          setReplyingTo(item);
                          setMessageActionsId(null);
                        }}
                      >
                        {t.reply}
                      </button>
                    ) : null}
                    {canModerate && !item.deleted ? (
                      <button
                        type="button"
                        className="irc__mod"
                        aria-label={t.deleteMessage}
                        onClick={() =>
                          void moderateGroupChatMessage(slug, channelSlug, item.publicId).then(() =>
                            setItems((current) =>
                              current.map((row) =>
                                row.publicId === item.publicId
                                  ? { ...row, body: null, deleted: true }
                                  : row,
                              ),
                            ),
                          )
                        }
                      >
                        <IconTrash size={14} />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <ChatComposer
          locale={locale}
          channelKey={`${slug}:${channelSlug}`}
          placeholder={t.placeholder}
          sendLabel={t.send}
          emojiLabel={t.emoji}
          reply={replyingTo}
          replyLabel={t.replyingTo}
          cancelReplyLabel={t.cancelReply}
          deletedLabel={t.deleted}
          onCancelReply={() => setReplyingTo(null)}
          onSend={sendMessage}
        />
      </section>

      <aside className="irc__rail irc__rail--members" aria-label={t.members}>
        {memberList}
      </aside>

      <Drawer
        open={channelOpen}
        onOpenChange={setChannelOpen}
        title={t.channels}
        closeLabel={t.close}
        side="left"
        className="irc-drawer"
      >
        <div className="irc-drawer__brand">
          <Link href={groupPath(locale, slug)} onClick={() => setChannelOpen(false)}>
            {groupName || t.back}
          </Link>
        </div>
        {channelList}
      </Drawer>

      <Drawer
        open={memberOpen}
        onOpenChange={setMemberOpen}
        title={t.members}
        closeLabel={t.close}
        side="right"
        className="irc-drawer"
      >
        {memberList}
      </Drawer>

      <RoomDialog
        open={createOpen}
        title={t.newChannel}
        closeLabel={t.close}
        onOpenChange={setCreateOpen}
      >
        <form className="irc-dialog" onSubmit={(event) => void createChannel(event)}>
          <label className="ss-label" htmlFor={`${formId}-channel`}>
            {t.channelName}
            <input
              id={`${formId}-channel`}
              className="ss-control"
              value={newSlug}
              maxLength={32}
              placeholder={t.channelHint}
              autoComplete="off"
              onChange={(event) => setNewSlug(event.target.value)}
            />
          </label>
          <label className="ss-label" htmlFor={`${formId}-channel-topic`}>
            {t.topic}
            <input
              id={`${formId}-channel-topic`}
              className="ss-control"
              value={newTopic}
              maxLength={240}
              onChange={(event) => setNewTopic(event.target.value)}
            />
          </label>
          <div className="ss-btn-row ss-btn-row--end">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              {t.cancel}
            </Button>
            <Button type="submit" disabled={!newSlug.trim()}>
              {t.create}
            </Button>
          </div>
        </form>
      </RoomDialog>

      <RoomDialog
        open={topicOpen}
        title={t.editTopic}
        closeLabel={t.close}
        onOpenChange={setTopicOpen}
      >
        <form className="irc-dialog" onSubmit={(event) => void saveTopic(event)}>
          <label className="ss-label" htmlFor={`${formId}-topic`}>
            {t.topic}
            <input
              id={`${formId}-topic`}
              className="ss-control"
              value={topicDraft}
              maxLength={240}
              onChange={(event) => setTopicDraft(event.target.value)}
            />
          </label>
          <div className="ss-btn-row ss-btn-row--end">
            <Button type="button" variant="ghost" onClick={() => setTopicOpen(false)}>
              {t.cancel}
            </Button>
            <Button type="submit">{t.saveTopic}</Button>
          </div>
        </form>
      </RoomDialog>
    </div>
  );
}
