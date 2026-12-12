'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { UserSummary } from '@sosyospark/contracts';
import { UserAvatar, Panel, PanelBody, PanelHead } from '../../components/ui';
import type { Locale, Messages } from '../locale';
import { publicUserPath } from '../auth/routes';
import { fetchUserFriends } from './social-api';

export function UserFriendsList({
  username,
  locale,
  messages,
}: {
  username: string;
  locale: Locale;
  messages: Messages;
}) {
  const [friends, setFriends] = useState<UserSummary[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(false),
    [hidden, setHidden] = useState(false);
  const generation = useRef(0),
    pending = useRef(false);
  async function load(next?: string) {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setError(false);
    const current = generation.current;
    try {
      const data = await fetchUserFriends(username, next);
      if (current !== generation.current) return;
      setFriends((old) =>
        next
          ? [
              ...new Map(
                [...old, ...data.friends].map((person) => [person.username, person]),
              ).values(),
            ]
          : data.friends,
      );
      setCursor(data.nextCursor);
      setHidden(false);
    } catch (e) {
      if (current !== generation.current) return;
      if (e && typeof e === 'object' && 'status' in e && [403, 404].includes(Number(e.status))) {
        setHidden(true);
        setFriends([]);
        setCursor(null);
      } else setError(true);
    } finally {
      if (current === generation.current) {
        pending.current = false;
        setLoading(false);
      }
    }
  }
  useEffect(() => {
    const current = generation.current + 1;
    generation.current = current;
    pending.current = false;
    setFriends([]);
    setCursor(null);
    setHidden(false);
    void load();
    return () => {
      generation.current = current + 1;
    };
    // Username is the privacy boundary for this resource.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);
  return (
    <Panel>
      <PanelHead title={messages.social.friendsPreviewTitle} />
      <PanelBody>
        {hidden ? (
          <p>{locale === 'tr' ? 'Arkadaş listesi gizli' : messages.social.friendsPrivate}</p>
        ) : (
          <>
            <div className="profile-friends-grid">
              {friends.map((friend) => (
                <Link
                  className="profile-friend"
                  key={friend.username}
                  href={publicUserPath(locale, friend.username)}
                >
                  <UserAvatar name={friend.displayName} src={friend.avatar.avatarUrl} size="lg" />
                  <span>{friend.displayName}</span>
                </Link>
              ))}
            </div>
            {loading ? <p role="status">{messages.infraLoading}</p> : null}
            {error ? (
              <button
                type="button"
                className="ss-button ss-button--secondary"
                onClick={() => void load(cursor ?? undefined)}
              >
                {messages.shell.retry}
              </button>
            ) : null}
            {!loading && !error && !friends.length ? <p>{messages.social.emptyFriends}</p> : null}
            {cursor && !error ? (
              <button
                type="button"
                className="ss-button ss-button--secondary"
                disabled={loading}
                onClick={() => void load(cursor)}
              >
                {messages.feed.loadMore}
              </button>
            ) : null}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}
