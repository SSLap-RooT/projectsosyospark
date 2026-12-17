'use client';

import { UploadGuidance, formatUploadSize, getUploadPolicy } from '../uploads/upload-guidance';
import { compressVideoForUpload } from '../uploads/compress-video';
import { isVideoFile } from '../uploads/upload-mime';

import {
  POST_BUSINESS_TAG_MAX_ITEMS,
  POST_BODY_MAX_LENGTH,
  POST_FRIEND_TAG_MAX_ITEMS,
  POST_VIDEO_MAX_SECONDS,
  type PostBusinessTag,
  type PostFriendTag,
  type PostScope,
  type PostVisibility,
} from '@sosyospark/contracts';
import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  IconBuilding,
  IconCalendar,
  IconClose,
  IconImage,
  IconPoll,
  IconSend,
  IconSmile,
  IconUsers,
  IconVideo,
} from '../../components/icons';
import { InlineAlert, UserAvatar } from '../../components/ui';
import { SOCIAL_EMOJIS } from '../../components/emoji-options';
import type { Locale, Messages } from '../locale';
import {
  FeedApiError,
  fetchBusinessTagOptions,
  fetchFriendTagOptions,
  uploadPostMedia,
} from './feed-api';

export type ComposerVisibility = Exclude<PostVisibility, 'public'>;

export interface ComposerSubmit {
  body: string | null;
  mediaTokens: string[];
  friendTagUserIds: string[];
  businessTagPublicIds: string[];
  scope: PostScope;
  visibility: ComposerVisibility;
  poll?: { question: string | null; options: string[] };
  interestPublicId?: string;
}

type SelectedMedia = {
  id: string;
  previewUrl: string;
  mediaToken?: string;
  error?: string;
  uploading: boolean;
  file: File;
};

/**
 * HTML5 video elementi ile dosyanın süresini okur. Süre okunamazsa null döner;
 * bu durumda backend doğrulamasına bırakılır.
 */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const finish = (duration: number | null) => {
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      finish(duration);
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export interface PostComposerProps {
  locale: Locale;
  messages: Messages;
  viewer: { displayName: string; avatarUrl: string | null };
  /** Media limit comes from the backend premium entitlement. */
  mediaLimit: number;
  /** City feed exposes scope + visibility; group feeds do not. */
  showAudience?: boolean;
  allowPoll?: boolean;
  allowEntityTags?: boolean;
  placeholder?: string;
  submitLabel?: string;
  context?: ReactNode;
  showToolLabels?: boolean;
  formId?: string;
  extra?: ReactNode;
  onSubmit: (input: ComposerSubmit) => Promise<void>;
  uploadMedia?: (file: File) => Promise<{ mediaToken: string }>;
}

export function PostComposer({
  locale,
  messages,
  viewer,
  mediaLimit,
  showAudience = true,
  allowPoll = false,
  allowEntityTags = false,
  placeholder,
  submitLabel,
  context,
  showToolLabels = false,
  formId = 'composer',
  extra,
  onSubmit,
  uploadMedia = uploadPostMedia,
}: PostComposerProps) {
  const [body, setBody] = useState('');
  const [media, setMedia] = useState<SelectedMedia[]>([]);
  const [pollMode, setPollMode] = useState(false);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [scope, setScope] = useState<PostScope>('district');
  const [visibility, setVisibility] = useState<ComposerVisibility>('same_city');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tagPanel, setTagPanel] = useState<'friends' | 'businesses' | null>(null);
  const [tagQuery, setTagQuery] = useState('');
  const tagMinimum = tagPanel === 'businesses' ? 1 : 2;
  const [tagLoading, setTagLoading] = useState(false);
  const [friendOptions, setFriendOptions] = useState<PostFriendTag[]>([]);
  const [businessOptions, setBusinessOptions] = useState<PostBusinessTag[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<PostFriendTag[]>([]);
  const [selectedBusinesses, setSelectedBusinesses] = useState<PostBusinessTag[]>([]);
  const previewUrls = useRef<string[]>([]);

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  useEffect(() => {
    setFriendOptions([]);
    setBusinessOptions([]);
    setTagLoading(Boolean(tagPanel && tagQuery.trim().length >= tagMinimum));
    if (!tagPanel || tagQuery.trim().length < tagMinimum) return undefined;
    let active = true;
    const timeout = window.setTimeout(() => {
      setTagLoading(true);
      const request =
        tagPanel === 'friends'
          ? fetchFriendTagOptions(tagQuery.trim()).then((items) => {
              if (active) setFriendOptions(items);
            })
          : fetchBusinessTagOptions(tagQuery.trim()).then((items) => {
              if (active) setBusinessOptions(items);
            });
      void request
        .catch(() => {
          if (active) {
            setFriendOptions([]);
            setBusinessOptions([]);
          }
        })
        .finally(() => {
          if (active) setTagLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [tagPanel, tagQuery, tagMinimum]);

  const uploading = media.some((item) => item.uploading);
  const tokens = media
    .map((item) => item.mediaToken)
    .filter((token): token is string => Boolean(token));

  /**
   * Sunucu ham dosyayı boyut sınırına göre reddeder; kullanıcı yükleme
   * bitene kadar beklemesin diye aynı sınır burada da uygulanır. Politika
   * alınamazsa ön kontrol atlanır ve karar sunucuya bırakılır.
   */
  async function withinLimit(file: File, kind: 'image' | 'video'): Promise<boolean> {
    let limit: number;
    try {
      const policy = await getUploadPolicy();
      limit = kind === 'video' ? policy.videoMaxBytes : policy.imageMaxBytes;
    } catch {
      return true;
    }
    if (file.size <= limit) return true;
    setError(messages.feed.fileTooLarge.replace('{size}', formatUploadSize(limit, locale)));
    return false;
  }

  async function onPickMedia(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, mediaLimit - media.length);
    event.target.value = '';
    const accepted: File[] = [];
    for (const file of files) {
      if (await withinLimit(file, 'image')) accepted.push(file);
    }
    if (!accepted.length) return;
    const selected: SelectedMedia[] = accepted.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrls.current.push(previewUrl);
      return { id: crypto.randomUUID(), previewUrl, uploading: true, file };
    });
    setMedia((current) => [...current, ...selected]);

    await Promise.all(
      selected.map(async (item) => {
        try {
          const uploaded = await uploadMedia(item.file);
          setMedia((current) =>
            current.map((candidate) =>
              candidate.id === item.id
                ? { ...candidate, mediaToken: uploaded.mediaToken, uploading: false }
                : candidate,
            ),
          );
        } catch (error) {
          setMedia((current) =>
            current.map((candidate) =>
              candidate.id === item.id
                ? {
                    ...candidate,
                    uploading: false,
                    error: error instanceof FeedApiError ? error.message : messages.feed.mediaError,
                  }
                : candidate,
            ),
          );
        }
      }),
    );
  }

  async function onPickVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || media.length >= mediaLimit) return;
    if (!(await withinLimit(file, 'video'))) return;
    const duration = await readVideoDuration(file);
    if (duration !== null && duration > POST_VIDEO_MAX_SECONDS) {
      setError(messages.feed.videoTooLong);
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrls.current.push(previewUrl);
    const item: SelectedMedia = {
      id: crypto.randomUUID(),
      previewUrl,
      uploading: true,
      file,
    };
    setMedia((current) => [...current, item]);
    try {
      const picked = (await compressVideoForUpload(file, POST_VIDEO_MAX_SECONDS)).file;
      const uploaded = await uploadMedia(picked);
      setMedia((current) =>
        current.map((candidate) =>
          candidate.id === item.id
            ? { ...candidate, mediaToken: uploaded.mediaToken, uploading: false }
            : candidate,
        ),
      );
    } catch (error) {
      setMedia((current) =>
        current.map((candidate) =>
          candidate.id === item.id
            ? {
                ...candidate,
                uploading: false,
                error: error instanceof FeedApiError ? error.message : messages.feed.mediaError,
              }
            : candidate,
        ),
      );
    }
  }

  function removeMedia(id: string) {
    setMedia((current) => current.filter((item) => item.id !== id));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || uploading) return;
    const trimmed = body.trim();
    const options = pollOptions.map((option) => option.trim()).filter(Boolean);
    if (!trimmed && tokens.length === 0 && (!pollMode || options.length < 2)) {
      setError(messages.feed.contentRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        body: trimmed || null,
        mediaTokens: tokens,
        friendTagUserIds: selectedFriends.map((friend) => friend.userId),
        businessTagPublicIds: selectedBusinesses.map((business) => business.publicId),
        scope,
        visibility,
        ...(pollMode ? { poll: { question: trimmed || null, options } } : {}),
      });
      setBody('');
      setVisibility('same_city');
      setMedia([]);
      setPollMode(false);
      setPollOptions(['', '']);
      setEmojiOpen(false);
      setSelectedFriends([]);
      setSelectedBusinesses([]);
      setTagPanel(null);
      setTagQuery('');
    } catch (error) {
      setError(error instanceof FeedApiError ? error.message : messages.feed.submitError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form id={formId} className="composer" onSubmit={submit}>
      <div className="composer__top">
        <UserAvatar name={viewer.displayName} src={viewer.avatarUrl} size="md" />
        <div className="composer__input-stack">
          {context ? <div className="composer__context">{context}</div> : null}
          <textarea
            className="composer__input"
            rows={2}
            value={body}
            maxLength={POST_BODY_MAX_LENGTH}
            placeholder={placeholder ?? messages.feed.composerOpen}
            aria-label={placeholder ?? messages.feed.composerOpen}
            suppressHydrationWarning
            onChange={(event) => setBody(event.target.value)}
          />
        </div>
      </div>

      {pollMode ? (
        <div className="composer__poll">
          {pollOptions.map((option, index) => (
            <div className="composer__poll-option" key={index}>
              <input
                value={option}
                maxLength={160}
                placeholder={`${messages.feed.pollOption} ${index + 1}`}
                aria-label={`${messages.feed.pollOption} ${index + 1}`}
                suppressHydrationWarning
                onChange={(event) =>
                  setPollOptions((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index ? event.target.value : item,
                    ),
                  )
                }
              />
            </div>
          ))}
          <div className="ss-btn-row">
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              disabled={pollOptions.length >= 6}
              onClick={() => setPollOptions((current) => [...current, ''])}
            >
              {messages.feed.pollAddOption}
            </button>
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              disabled={pollOptions.length <= 2}
              onClick={() => setPollOptions((current) => current.slice(0, -1))}
            >
              {messages.feed.pollRemoveOption}
            </button>
          </div>
        </div>
      ) : null}

      {media.length > 0 ? (
        <div className="composer__media">
          {media.map((item) => (
            <div key={item.id} className="composer__thumb">
              {isVideoFile(item.file) ? (
                <video src={item.previewUrl} playsInline preload="metadata" muted />
              ) : (
                <img src={item.previewUrl} alt="" />
              )}
              <button
                type="button"
                className="composer__thumb-remove"
                aria-label={messages.feed.removeImage}
                onClick={() => removeMedia(item.id)}
              >
                <IconClose size={16} />
              </button>
              {item.uploading ? (
                <span className="composer__thumb-state">{messages.feed.uploading}</span>
              ) : null}
              {item.error ? (
                <span className="composer__thumb-state" role="alert">
                  {item.error}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {allowEntityTags && (selectedFriends.length > 0 || selectedBusinesses.length > 0) ? (
        <div className="composer__tags" aria-label={messages.feed.tagFriend}>
          {selectedFriends.map((friend) => (
            <span className="composer__tag" key={friend.userId}>
              {friend.displayName}
              <button
                type="button"
                aria-label={`${messages.feed.removeTag}: ${friend.displayName}`}
                onClick={() =>
                  setSelectedFriends((current) =>
                    current.filter((item) => item.userId !== friend.userId),
                  )
                }
              >
                <IconClose size={13} />
              </button>
            </span>
          ))}
          {selectedBusinesses.map((business) => (
            <span className="composer__tag" key={business.publicId}>
              {business.name}
              <button
                type="button"
                aria-label={`${messages.feed.removeTag}: ${business.name}`}
                onClick={() =>
                  setSelectedBusinesses((current) =>
                    current.filter((item) => item.publicId !== business.publicId),
                  )
                }
              >
                <IconClose size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {allowEntityTags && tagPanel ? (
        <section
          className="composer__tag-panel"
          aria-label={messages.feed[tagPanel === 'friends' ? 'tagFriend' : 'tagBusiness']}
        >
          <div className="composer__tag-panel-head">
            <strong>
              {tagPanel === 'friends' ? messages.feed.tagFriend : messages.feed.tagBusiness}
            </strong>
            <button
              type="button"
              aria-label={messages.closeLabel}
              onClick={() => setTagPanel(null)}
            >
              <IconClose size={17} />
            </button>
          </div>
          <input
            className="composer__tag-search"
            type="search"
            value={tagQuery}
            placeholder={messages.feed.tagSearchPlaceholder}
            aria-label={messages.feed.tagSearchPlaceholder}
            onChange={(event) => setTagQuery(event.target.value)}
          />
          {tagLoading ? <p>{messages.feed.tagOptionsLoading}</p> : null}
          {tagPanel === 'friends' && tagQuery.trim().length < tagMinimum ? (
            <p>
              {locale === 'tr'
                ? 'Aramak için en az 2 karakter yaz.'
                : locale === 'de'
                  ? 'Mindestens 2 Zeichen eingeben.'
                  : 'Type at least 2 characters to search.'}
            </p>
          ) : null}
          {!tagLoading && tagQuery.trim().length >= tagMinimum ? (
            <ul>
              {tagPanel === 'friends'
                ? friendOptions.map((friend) => {
                    const selected = selectedFriends.some((item) => item.userId === friend.userId);
                    return (
                      <li key={friend.userId}>
                        <button
                          type="button"
                          disabled={selected || selectedFriends.length >= POST_FRIEND_TAG_MAX_ITEMS}
                          onClick={() => setSelectedFriends((current) => [...current, friend])}
                        >
                          <UserAvatar name={friend.displayName} src={friend.avatarUrl} size="xs" />
                          <span>
                            <strong>{friend.displayName}</strong>
                            <small>@{friend.username}</small>
                          </span>
                        </button>
                      </li>
                    );
                  })
                : businessOptions.map((business) => {
                    const selected = selectedBusinesses.some(
                      (item) => item.publicId === business.publicId,
                    );
                    return (
                      <li key={business.publicId}>
                        <button
                          type="button"
                          disabled={
                            selected || selectedBusinesses.length >= POST_BUSINESS_TAG_MAX_ITEMS
                          }
                          onClick={() => setSelectedBusinesses((current) => [...current, business])}
                        >
                          <UserAvatar name={business.name} src={business.logoUrl} size="xs" />
                          <span>
                            <strong>{business.name}</strong>
                            <small>
                              @{business.slug}
                              {business.verified ? ' · ' + messages.feed.businessBadge : ''}
                            </small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
            </ul>
          ) : null}
          {!tagLoading &&
          tagQuery.trim().length >= tagMinimum &&
          (tagPanel === 'friends' ? friendOptions.length === 0 : businessOptions.length === 0) ? (
            <p>{messages.feed.tagOptionsEmpty}</p>
          ) : null}
        </section>
      ) : null}

      {emojiOpen ? (
        <div className="composer__emoji" role="listbox" aria-label={messages.feed.addEmoji}>
          {SOCIAL_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="option"
              aria-selected="false"
              onClick={() => {
                setBody((current) => `${current}${emoji}`.slice(0, POST_BODY_MAX_LENGTH));
                setEmojiOpen(false);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <div style={{ padding: '0 1rem 0.5rem' }}>
          <InlineAlert>{error}</InlineAlert>
        </div>
      ) : null}

      {extra}

      <UploadGuidance kind="post" locale={locale} />
      <div className="composer__bar">
        <label
          className={`composer__tool${showToolLabels ? ' composer__tool--labeled' : ''}`}
          title={messages.feed.addImages}
        >
          <IconImage size={22} />
          <span className={showToolLabels ? undefined : 'ss-sr-only'}>
            {showToolLabels ? messages.feed.addPhoto : messages.feed.addImages}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
            multiple
            disabled={media.length >= mediaLimit}
            suppressHydrationWarning
            onChange={(event) => void onPickMedia(event)}
          />
        </label>

        <label
          className={`composer__tool${showToolLabels ? ' composer__tool--labeled' : ''}`}
          title={messages.feed.addVideo}
        >
          <IconVideo size={22} />
          <span className={showToolLabels ? undefined : 'ss-sr-only'}>
            {messages.feed.addVideo}
          </span>
          <input
            type="file"
            accept="video/mp4,video/quicktime,video/x-flv,.mp4,.mov,.flv"
            disabled={media.length >= mediaLimit}
            suppressHydrationWarning
            onChange={(event) => void onPickVideo(event)}
          />
        </label>

        {allowEntityTags ? (
          <>
            <button
              type="button"
              className={`composer__tool composer__tool--labeled${tagPanel === 'friends' ? ' is-active' : ''}`}
              onClick={() => {
                setTagQuery('');
                setTagPanel((current) => (current === 'friends' ? null : 'friends'));
              }}
            >
              <IconUsers size={21} />
              <span>{messages.feed.tagFriend}</span>
            </button>
            <button
              type="button"
              className={`composer__tool composer__tool--labeled${tagPanel === 'businesses' ? ' is-active' : ''}`}
              onClick={() => {
                setTagQuery('');
                setTagPanel((current) => (current === 'businesses' ? null : 'businesses'));
              }}
            >
              <IconBuilding size={21} />
              <span>{messages.feed.tagBusiness}</span>
            </button>
          </>
        ) : null}

        {allowPoll ? (
          <button
            type="button"
            className={`composer__tool${pollMode ? ' is-active' : ''}`}
            aria-pressed={pollMode}
            title={messages.feed.pollToggle}
            onClick={() => setPollMode((current) => !current)}
          >
            <IconPoll size={22} />
            <span className="ss-sr-only">{messages.feed.pollToggle}</span>
          </button>
        ) : null}

        <button
          type="button"
          className={`composer__tool${emojiOpen ? ' is-active' : ''}`}
          aria-pressed={emojiOpen}
          title={messages.feed.addEmoji}
          onClick={() => setEmojiOpen((current) => !current)}
        >
          <IconSmile size={22} />
          <span className="ss-sr-only">{messages.feed.addEmoji}</span>
        </button>

        {showAudience ? (
          <div>
            <small>
              {visibility === 'friends'
                ? 'Akışta ve profilinde yalnızca sen ve arkadaşların görebilir.'
                : scope === 'province'
                  ? 'İl akışında görünebilir.'
                  : 'İlçe akışında görünebilir.'}
              {selectedFriends.length ? ' Etiketlediğin kişiler bildirim alabilir.' : ''}
            </small>
            <details>
              <summary>Önizle</summary>
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{body}</p>
            </details>
          </div>
        ) : null}
        <div className="composer__pills">
          {showAudience ? (
            <>
              <select
                className="composer__pill"
                value={scope}
                aria-label={messages.feed.scopeLabel}
                onChange={(event) => setScope(event.target.value as PostScope)}
              >
                <option value="district">{messages.feed.scopeDistrict}</option>
                <option value="province">{messages.feed.scopeProvince}</option>
              </select>
              <label
                className="composer__pill"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  minHeight: 44,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={visibility === 'friends'}
                  disabled={submitting}
                  onChange={(e) => setVisibility(e.target.checked ? 'friends' : 'same_city')}
                  style={{ width: 18, height: 18, margin: 0 }}
                />
                {messages.feed.visibilityFriends}
              </label>
            </>
          ) : null}
          <button
            type="submit"
            className="ss-button ss-button--primary ss-button--sm ss-btn-pill"
            disabled={submitting || uploading}
          >
            <IconSend size={16} />
            {submitting ? messages.feed.submitting : (submitLabel ?? messages.feed.submit)}
          </button>
        </div>
      </div>
    </form>
  );
}

/**
 * Shown instead of the composer when the backend says the viewer has not checked
 * in at an event yet. The rule is enforced server side; this only explains it.
 */
export function PostingLockedCard({
  messages,
  eventsHref,
  checking = false,
}: {
  messages: Messages;
  eventsHref: string;
  checking?: boolean;
}) {
  return (
    <section className="composer composer--locked" id="composer">
      <span className="composer--locked__icon">
        <IconCalendar size={22} />
      </span>
      <div className="composer--locked__body">
        <strong>{checking ? messages.feed.checkingTitle : messages.feed.lockedTitle}</strong>
        <p>{checking ? messages.feed.checkingBody : messages.feed.lockedBody}</p>
        {checking ? null : (
          <div className="ss-btn-row">
            <Link className="ss-button ss-button--primary ss-button--sm" href={eventsHref}>
              {messages.feed.lockedCta}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
