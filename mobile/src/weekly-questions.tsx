import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { useApp } from './app-context';
import { api } from './runtime';
import { Query } from './screen-kit';
import { Button, Card, Txt, useAction } from './ui';
import { useLocale } from './locale';

function WeeklyRefresh({ refresh }: { refresh: () => void }) {
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  return null;
}

export function NativeWeeklyStrip() {
  const { user, navigate } = useApp();
  const { locale } = useLocale();
  if (user.accountKind !== 'member') return null;
  const heading = {
    tr: 'İlçenin haftalık sorusu',
    en: 'District question of the week',
    de: 'Wochenfrage des Bezirks',
  }[locale];
  return (
    <Query
      embedded
      identity="feed-weekly"
      load={() => api<WeeklyQuestion[]>('/api/v1/neighborhood/weekly')}
    >
      {(questions, refresh) => (
        <>
          <WeeklyRefresh refresh={refresh} />
          {questions[0] ? (
            <Button
              secondary
              title={`${heading} · ${questions[0].question}`}
              onPress={() => navigate({ name: 'districtQuestion', id: questions[0]!.id })}
            />
          ) : null}
        </>
      )}
    </Query>
  );
}

export function CurrentWeeklyQuestions() {
  const { user } = useApp();
  return (
    <Query
      embedded
      identity="district-weekly"
      load={() => api<WeeklyQuestion[]>('/api/v1/neighborhood/weekly')}
    >
      {(questions, refresh) => (
        <>
          <WeeklyRefresh refresh={refresh} />
          {questions.map((question) => (
            <WeeklyCard
              key={question.id}
              question={question}
              canVote={
                user.accountKind === 'member' && user.location?.districtId === question.districtId
              }
              refresh={refresh}
            />
          ))}
        </>
      )}
    </Query>
  );
}

export function WeeklyQuestionPage({ id }: { id: string }) {
  const { user } = useApp();
  const member = user.accountKind === 'member';
  return (
    <Query
      identity={`weekly-question/${member}/${id}`}
      load={async () =>
        member
          ? [await api<WeeklyQuestion>(`/api/v1/neighborhood/weekly/${encodeURIComponent(id)}`)]
          : api<WeeklyQuestion[]>(`/api/v1/public/weekly-questions?post=${encodeURIComponent(id)}`)
      }
    >
      {(questions, refresh) => (
        <>
          <WeeklyRefresh refresh={refresh} />
          {questions[0] ? (
            <WeeklyCard
              question={questions[0]}
              canVote={member && user.location?.districtId === questions[0].districtId}
              refresh={refresh}
            />
          ) : (
            <Txt translateText>Soru bulunamadı.</Txt>
          )}
        </>
      )}
    </Query>
  );
}

function WeeklyCard({
  question,
  canVote,
  refresh,
}: {
  question: WeeklyQuestion;
  canVote: boolean;
  refresh: () => void;
}) {
  const { busy, run } = useAction();
  const { locale } = useLocale();
  const { navigate } = useApp();
  const voteLabel = { tr: 'oy', en: 'votes', de: 'Stimmen' }[locale];
  return (
    <Card>
      <Txt muted>{question.district}</Txt>
      <Txt large>{question.question}</Txt>
      <Txt>
        {question.totalVotes} {voteLabel}
      </Txt>
      {canVote && question.totalVotes >= 3 ? (
        <>
          <Button
            secondary
            title="Buluşma taslağı oluştur"
            onPress={() =>
              navigate({ name: 'eventCreate', question: question.question.slice(0, 160) })
            }
          />
          <Txt muted>Oy vermek otomatik kayıt oluşturmaz.</Txt>
        </>
      ) : null}
      {question.options.map((option) => (
        <Button
          key={option.id}
          secondary={question.viewerOptionId !== option.id}
          title={`${option.body} · ${option.votes}`}
          disabled={busy || !canVote || !question.active || !!question.viewerOptionId}
          onPress={() =>
            void run(async () => {
              try {
                await api(`/api/v1/neighborhood/weekly/${question.id}/vote`, {
                  method: 'POST',
                  body: { optionId: option.id },
                });
              } finally {
                refresh();
              }
            })
          }
        />
      ))}
      {!question.active ? (
        <Txt translateText>Bu soru oylamaya kapalı.</Txt>
      ) : !canVote ? (
        <Txt translateText>Yalnız bu ilçedeki üyeler oy kullanabilir.</Txt>
      ) : null}
    </Card>
  );
}
