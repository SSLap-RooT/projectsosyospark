'use client';
import { useEffect, useState } from 'react';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { PageHeader, Panel, PanelBody, PanelHead } from '../../components/ui';
import { authPath } from '../auth/routes';
import { PollView } from '../feed/post-card';
import { getMessages, type Locale } from '../locale';
import { GuestActionProvider, useGuestAction } from '../public/guest-login-dialog';
import { useNeighborhoodData } from './hook';
import { api, tr, weeklyPath, weeklyHeading } from './shared';
import styles from './surface.module.css';

export function useQuestionUpdates(reload: () => void, id?: string) {
  useEffect(() => {
    const stream =
      typeof EventSource === 'undefined'
        ? null
        : new EventSource('/api/v1/public/weekly-questions/stream' + (id ? '?post=' + id : ''));
    stream?.addEventListener('question-changed', reload);
    stream?.addEventListener('open', reload);
    window.addEventListener('focus', reload);
    // Also recover fresh results if a proxy or browser delays the event stream.
    const timer = window.setInterval(() => {
      if (!document.hidden) reload();
    }, 30000);
    return () => {
      stream?.close();
      window.clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload, id]);
}
export function WeeklyPoll({
  question: q,
  locale,
  onVote,
}: {
  question: WeeklyQuestion;
  locale: Locale;
  onVote?: (id: string) => void;
}) {
  return (
    <Panel>
      <PanelHead title={weeklyHeading(locale)} description={'SosyoSpark · ' + q.district} />
      <PanelBody className={styles.platformPoll ?? ''}>
        {q.totalVotes >= 3 ? (
          <p>
            <a href={authPath(locale, 'createEvent') + '?question=' + encodeURIComponent(q.id)}>
              Bu talepten buluşma taslağı oluştur
            </a>{' '}
            · Oylar kayıt sayılmaz.
          </p>
        ) : null}
        <PollView
          messages={getMessages(locale)}
          showResults
          poll={{
            publicId: q.id,
            question: q.question,
            closesAt: q.closedAt,
            totalVotes: q.totalVotes,
            viewerOptionPublicId: q.viewerOptionId,
            options: q.options.map((o, position) => ({
              position,
              publicId: o.id,
              body: o.body,
              voteCount: o.votes,
              votedByViewer: o.id === q.viewerOptionId,
            })),
          }}
          {...(q.active && onVote ? { onVote } : {})}
        />
      </PanelBody>
    </Panel>
  );
}
export function GuestWeeklyPoll({
  question,
  locale,
}: {
  question: WeeklyQuestion;
  locale: Locale;
}) {
  const open = useGuestAction();
  return <WeeklyPoll question={question} locale={locale} onVote={open} />;
}
export function WeeklyQuestionDetail({
  id,
  locale,
  authenticated,
  canVote,
  homeHref,
}: {
  id: string;
  locale: Locale;
  authenticated: boolean;
  canVote: boolean;
  homeHref: string;
}) {
  const path =
    authenticated && canVote ? 'neighborhood/weekly/' + id : 'public/weekly-questions?post=' + id;
  const { value, error, reload } = useNeighborhoodData<WeeklyQuestion | WeeklyQuestion[]>(path);
  useQuestionUpdates(reload, id);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const q = Array.isArray(value) ? value[0] : value;
  async function vote(optionId: string) {
    setBusy(true);
    setMessage('');
    try {
      await api('neighborhood/weekly/' + id + '/vote', { optionId });
      reload();
    } catch {
      setMessage(
        tr(
          locale,
          'Oy kaydedilemedi. Anketi ve bağlantını kontrol edip tekrar dene.',
          'Vote could not be saved. Check the poll and connection, then retry.',
          'Stimme konnte nicht gespeichert werden. Bitte erneut versuchen.',
        ),
      );
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ss-page">
      <PageHeader
        title={weeklyHeading(locale)}
        back={{ href: homeHref, label: getMessages(locale).shell.back }}
      />
      {error ? (
        <button className="ss-button ss-button--secondary" onClick={reload}>
          {tr(locale, 'Tekrar dene', 'Retry', 'Erneut versuchen')}
        </button>
      ) : null}
      {q ? (
        authenticated ? (
          <WeeklyPoll
            question={q}
            locale={locale}
            {...(canVote && !busy ? { onVote: (option: string) => void vote(option) } : {})}
          />
        ) : (
          <GuestActionProvider locale={locale} returnPath={weeklyPath(locale, id)}>
            <GuestWeeklyPoll question={q} locale={locale} />
          </GuestActionProvider>
        )
      ) : (
        <p>
          {error
            ? tr(
                locale,
                'Anket yüklenemedi. Yayından kaldırılmış olabilir.',
                'The poll could not be loaded. It may have been removed.',
                'Die Umfrage konnte nicht geladen werden. Sie wurde möglicherweise entfernt.',
              )
            : value
              ? tr(
                  locale,
                  'Anket yayından kaldırılmış.',
                  'This poll has been removed.',
                  'Diese Umfrage wurde entfernt.',
                )
              : tr(locale, 'Anket yükleniyor…', 'Loading poll…', 'Umfrage wird geladen…')}
        </p>
      )}
      {q && authenticated && !canVote && q.active ? (
        <p>
          {tr(
            locale,
            'Bu ankete kayıtlı ilçesindeki üyeler oy verebilir.',
            'Members registered in this district can vote.',
            'Mitglieder dieses Bezirks können abstimmen.',
          )}
        </p>
      ) : null}
      {message && (
        <p role="alert" className={styles.text}>
          {message}
        </p>
      )}
    </div>
  );
}
