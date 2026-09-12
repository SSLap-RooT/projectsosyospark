'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ShowcaseConversation, ShowcaseMessagesResponse } from '@sosyospark/contracts';
import { IconSend, IconShoppingBag, IconUser } from '../../components/icons';
import { EmptyBlock, InlineAlert, PageContainer, Panel, RowSkeleton } from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';
import {
  fetchShowcaseConversations,
  fetchShowcaseMessages,
  markShowcaseConversationRead,
  sendShowcaseMessage,
  ShowcaseApiError,
} from './showcase-api';
import { formatPriceKurus } from './showcase-card';

export function ShowcaseConversationsPage({
  locale,
  messages,
  activeConversationPublicId,
}: {
  locale: Locale;
  messages: Messages;
  activeConversationPublicId?: string;
  currentUsername?: string;
}) {
  const [conversations, setConversations] = useState<ShowcaseConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    activeConversationPublicId ?? null,
  );
  const [activeConvData, setActiveConvData] = useState<ShowcaseMessagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [msgBody, setMsgBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  async function loadConversations() {
    try {
      const res = await fetchShowcaseConversations();
      setConversations(res.conversations);
      if (!activeConvId && res.conversations.length > 0 && res.conversations[0]) {
        setActiveConvId(res.conversations[0].publicId);
      }
    } catch {
      setError(messages.showcase.loadError);
    } finally {
      setLoading(false);
    }
  }

  async function loadActiveMessages(convId: string) {
    setLoadingConv(true);
    setError(null);
    try {
      const res = await fetchShowcaseMessages(convId);
      setActiveConvData(res);
      void markShowcaseConversationRead(convId);
    } catch {
      setError(messages.showcase.loadError);
    } finally {
      setLoadingConv(false);
    }
  }

  useEffect(() => {
    void loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeConvId) {
      void loadActiveMessages(activeConvId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConvData?.messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !msgBody.trim() || sending) return;

    setSending(true);
    setError(null);
    try {
      const sentMsg = await sendShowcaseMessage(activeConvId, { body: msgBody.trim() });
      setMsgBody('');
      setActiveConvData((prev) =>
        prev
          ? {
              ...prev,
              messages: [...prev.messages, sentMsg],
            }
          : null,
      );
      void loadConversations();
    } catch (err) {
      if (err instanceof ShowcaseApiError) {
        if (err.code === 'SHOWCASE_PROHIBITED_CONTENT') {
          setError(messages.showcase.prohibitedContentError);
        } else if (err.code === 'CHAT_COOLDOWN') {
          setError(messages.showcase.submitError);
        } else if (err.code === 'SHOWCASE_CONVERSATION_CLOSED') {
          setError(messages.showcase.conversationClosedBanner);
        } else {
          setError(err.message || messages.showcase.submitError);
        }
      } else {
        setError(messages.showcase.submitError);
      }
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      </PageContainer>
    );
  }

  const activeConv =
    activeConvData?.conversation || conversations.find((c) => c.publicId === activeConvId);

  return (
    <PageContainer>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>
          {messages.showcase.messagesTitle}
        </h1>
      </div>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      {conversations.length === 0 ? (
        <EmptyBlock
          icon={<IconShoppingBag size={28} />}
          title={messages.showcase.conversationsTitle}
          description={messages.showcase.emptyConversations}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(280px, 340px) 1fr',
            gap: '1.25rem',
            minHeight: '600px',
            background: 'var(--ss-color-bg-surface)',
            border: '1px solid var(--ss-color-border-subtle)',
            borderRadius: 'var(--ss-radius-lg)',
            overflow: 'hidden',
          }}
        >
          {/* Left: Conversation List */}
          <div
            style={{
              borderRight: '1px solid var(--ss-color-border-subtle)',
              overflowY: 'auto',
              maxHeight: '700px',
            }}
          >
            {conversations.map((c) => {
              const isSelected = c.publicId === activeConvId;
              return (
                <button
                  key={c.publicId}
                  type="button"
                  onClick={() => setActiveConvId(c.publicId)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.875rem 1rem',
                    border: 'none',
                    borderBottom: '1px solid var(--ss-color-border-subtle)',
                    background: isSelected ? 'var(--ss-color-bg-subtle)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    gap: '0.75rem',
                    alignItems: 'center',
                    transition: 'background-color 0.15s ease',
                  }}
                >
                  {/* Item Image */}
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      minWidth: '44px',
                      borderRadius: 'var(--ss-radius-md)',
                      overflow: 'hidden',
                      background: 'var(--ss-color-bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {c.item.coverImageUrl ? (
                      <img
                        src={c.item.coverImageUrl}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <IconShoppingBag size={20} />
                    )}
                  </div>

                  <div style={{ flexGrow: 1, overflow: 'hidden' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                        {c.otherUser.displayName}
                      </span>
                      {c.unreadCount > 0 ? (
                        <span
                          style={{
                            background: 'var(--ss-color-brand)',
                            color: '#fff',
                            borderRadius: '50%',
                            padding: '0.1rem 0.4rem',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                          }}
                        >
                          {c.unreadCount}
                        </span>
                      ) : null}
                    </div>

                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--ss-color-brand)',
                        fontWeight: 600,
                      }}
                    >
                      {c.item.title} ({formatPriceKurus(c.item.priceKurus)})
                    </div>

                    <div
                      style={{
                        fontSize: '0.775rem',
                        color: 'var(--ss-color-text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.lastMessagePreview || 'Sohbet başlatıldı'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Active Chat Room */}
          <div style={{ display: 'flex', flexDirection: 'column', height: '700px' }}>
            {activeConv ? (
              <>
                {/* Header */}
                <div className="showcase-chat-header">
                  <div className="showcase-chat-item-summary">
                    {activeConv.item.coverImageUrl ? (
                      <img
                        className="showcase-chat-item-thumb"
                        src={activeConv.item.coverImageUrl}
                        alt=""
                      />
                    ) : null}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                        {activeConv.item.title}
                      </div>
                      <div
                        style={{
                          color: 'var(--ss-color-brand)',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                        }}
                      >
                        {formatPriceKurus(activeConv.item.priceKurus)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Link
                      className="ss-button ss-button--ghost ss-button--sm"
                      href={publicUserPath(locale, activeConv.otherUser.username)}
                    >
                      <IconUser size={15} />
                      {activeConv.otherUser.displayName}
                    </Link>
                  </div>
                </div>

                {/* Status Banners */}
                {activeConv.item.status === 'reserved' ? (
                  <div className="showcase-chat-banner showcase-chat-banner--warning">
                    {messages.showcase.conversationReservedBanner}
                  </div>
                ) : activeConv.item.status === 'sold' || activeConv.item.status === 'archived' ? (
                  <div className="showcase-chat-banner showcase-chat-banner--info">
                    {messages.showcase.conversationClosedBanner}
                  </div>
                ) : null}

                {/* Messages Timeline */}
                <div
                  style={{
                    flexGrow: 1,
                    overflowY: 'auto',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  {loadingConv ? (
                    <RowSkeleton count={3} />
                  ) : (
                    activeConvData?.messages.map((msg) => (
                      <div
                        key={msg.publicId}
                        style={{
                          alignSelf: msg.isMine ? 'flex-end' : 'flex-start',
                          maxWidth: '75%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: msg.isMine ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            background: msg.isMine
                              ? 'var(--ss-color-primary)'
                              : 'var(--ss-color-bg-muted)',
                            color: msg.isMine
                              ? 'var(--ss-color-primary-fg)'
                              : 'var(--ss-color-text-primary)',
                            padding: '0.625rem 0.875rem',
                            borderRadius: 'var(--ss-radius-lg)',
                            borderBottomRightRadius: msg.isMine ? '2px' : undefined,
                            borderBottomLeftRadius: !msg.isMine ? '2px' : undefined,
                            fontSize: '0.9rem',
                            lineHeight: 1.45,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          {msg.body}
                        </div>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--ss-color-text-muted)',
                            marginTop: '0.2rem',
                          }}
                        >
                          {new Date(msg.createdAt).toLocaleTimeString(locale, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Composer */}
                {activeConvData?.canSendMessages !== false ? (
                  <form
                    onSubmit={handleSend}
                    style={{
                      padding: '0.875rem 1.25rem',
                      borderTop: '1px solid var(--ss-color-border-subtle)',
                      display: 'flex',
                      gap: '0.625rem',
                      alignItems: 'center',
                    }}
                  >
                    <input
                      type="text"
                      className="ss-input"
                      style={{ flexGrow: 1 }}
                      placeholder={messages.showcase.messagePlaceholder}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      maxLength={2000}
                      disabled={sending}
                    />
                    <button
                      type="submit"
                      className="ss-button ss-button--primary"
                      disabled={!msgBody.trim() || sending}
                    >
                      <IconSend size={16} />
                      {sending ? '…' : messages.showcase.sendMessage}
                    </button>
                  </form>
                ) : null}
              </>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  color: 'var(--ss-color-text-secondary)',
                }}
              >
                Sohbet seçin
              </div>
            )}
          </div>
        </div>
      )}
    </PageContainer>
  );
}
