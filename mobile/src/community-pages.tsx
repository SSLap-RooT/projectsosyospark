import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  cityDiscoverResponseSchema,
  type UserSummary,
  type SurveyQuestion,
  submitSurveyAnswersRequestSchema,
  neighborhoodCategories,
  neighborhoodFields,
  neighborhoodOptions,
  neighborhoodPostInput,
  type NeighborhoodCategory,
  type NeighborhoodState,
  type NeighborhoodPlace,
  type NeighborhoodPost,
  type NeighborhoodReply,
} from '@sosyospark/contracts';
import * as social from './reference-api/social';
import * as survey from './reference-api/survey';
import { useApp } from './app-context';
import { Query, Pages, Tabs } from './screen-kit';
import { NativeForm, text, type FormSpec } from './native-form';
import { CheckboxField, SelectField } from './forms';
import { Avatar } from './remote-media';
import { Button, Card, Field, Txt, useAction, styles } from './ui';
import { api } from './runtime';
import { dateTime } from './format';
import { useFeatureCopy, useLocale } from './locale';
import { CurrentWeeklyQuestions } from './weekly-questions';
export { WeeklyQuestionPage } from './weekly-questions';

export function NativeFriendsPage({
  incoming,
  requestId,
  requesterName,
}: { incoming?: boolean; requestId?: string; requesterName?: string } = {}) {
  const [focused, setFocused] = useState(Boolean(incoming && (requestId || requesterName)));
  const [tab, setTab] = useState<'friends' | 'incoming' | 'outgoing' | 'search'>(
      incoming ? 'incoming' : 'friends',
    ),
    [term, setTerm] = useState(''),
    [query, setQuery] = useState('');
  const { busy, run } = useAction(),
    { navigate } = useApp();
  const header = (
    <>
      <Txt large translateText>
        Arkadaşlar
      </Txt>
      {focused ? (
        <Button title="Tüm gelen istekler" secondary onPress={() => setFocused(false)} />
      ) : null}
      <Tabs
        value={tab}
        onChange={(next) => {
          setFocused(false);
          setTab(next);
        }}
        items={[
          { id: 'friends', label: 'Arkadaşlarım' },
          { id: 'incoming', label: 'Gelen istekler' },
          { id: 'outgoing', label: 'Gönderilen istekler' },
          { id: 'search', label: 'Kişi ara' },
        ]}
      />
    </>
  );
  if (tab === 'friends')
    return (
      <Pages
        identity="friends"
        load={async (cursor) => {
          const data = await social.fetchFriends(cursor);
          return { items: data.friends, nextCursor: data.nextCursor };
        }}
        itemKey={(item) => item.username}
        empty="Henüz bir arkadaşın yok."
        header={header}
        render={(person, refresh) => (
          <Person person={person}>
            <Button
              secondary
              title="Arkadaşlıktan çıkar"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await social.removeFriend(person.username);
                  refresh();
                })
              }
            />
          </Person>
        )}
      />
    );
  if (tab === 'search')
    return (
      <Query
        identity={`people-search/${query}`}
        load={() => (query.length >= 2 ? social.searchPeople(query, 8) : Promise.resolve([]))}
      >
        {(people, refresh) => (
          <>
            {header}
            <Card>
              <Field
                label="Kişi, etkinlik, grup veya işletme"
                value={term}
                onChangeText={setTerm}
              />
              <Button title="Ara" onPress={() => setQuery(term.trim())} />
            </Card>
            {query.length >= 2
              ? (['events', 'groups', 'businesses'] as const).map((category) => (
                  <Query
                    key={category}
                    identity={query + category}
                    load={() =>
                      api(
                        `/api/v1/discover/city?category=${category}&q=${encodeURIComponent(query.slice(0, 80))}`,
                        {},
                        cityDiscoverResponseSchema.parse,
                      )
                    }
                  >
                    {(data) => (
                      <>
                        {data.events.map((x) => (
                          <Button
                            key={x.slug}
                            title={'Etkinlik · ' + x.title}
                            onPress={() => navigate({ name: 'event', slug: x.slug })}
                          />
                        ))}
                        {data.groups.map((x) => (
                          <Button
                            key={x.slug}
                            title={'Grup · ' + x.name}
                            onPress={() => navigate({ name: 'group', slug: x.slug })}
                          />
                        ))}
                        {data.businesses.map((x) => (
                          <Button
                            key={x.slug}
                            title={'İşletme · ' + x.displayName}
                            onPress={() => navigate({ name: 'organization', slug: x.slug })}
                          />
                        ))}
                      </>
                    )}
                  </Query>
                ))
              : null}
            {people.map((person) => (
              <Card key={person.userId}>
                <Avatar uri={person.avatarUrl} name={person.displayName} />
                <Txt>{person.displayName}</Txt>
                <Txt muted>@{person.username}</Txt>
                <Button
                  secondary
                  title="Profili gör"
                  onPress={() => navigate({ name: 'profile', username: person.username })}
                />
              </Card>
            ))}
          </>
        )}
      </Query>
    );
  return (
    <Pages
      identity={`friend-requests/${tab}/${focused ? (requestId ?? requesterName) : 'all'}`}
      load={async (cursor) => {
        if (focused && tab === 'incoming') {
          let after = cursor;
          const seen = new Set<string>();
          for (;;) {
            const page = await social.fetchFriendRequests('incoming', after);
            const selected = page.requests.find((r) =>
              requestId ? r.publicId === requestId : r.requester.username === requesterName,
            );
            if (selected || !page.nextCursor || seen.has(page.nextCursor))
              return { items: selected ? [selected] : [], nextCursor: null };
            seen.add(page.nextCursor);
            after = page.nextCursor;
          }
        }
        const data = await social.fetchFriendRequests(tab, cursor);
        return { items: data.requests, nextCursor: data.nextCursor };
      }}
      itemKey={(request) => request.publicId}
      empty={focused ? 'Bu istek artık beklemede değil.' : 'Arkadaşlık isteği yok.'}
      header={header}
      render={(request, refresh) => (
        <Person person={tab === 'incoming' ? request.requester : request.recipient}>
          {tab === 'incoming' ? (
            <View style={styles.row}>
              <Button
                title="Kabul et"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await social.acceptFriendRequest(request.publicId);
                    refresh();
                  })
                }
              />
              <Button
                secondary
                title="Reddet"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await social.rejectFriendRequest(request.publicId);
                    refresh();
                  })
                }
              />
            </View>
          ) : (
            <Button
              secondary
              title="İsteği geri çek"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await social.cancelFriendRequest(request.publicId);
                  refresh();
                })
              }
            />
          )}
        </Person>
      )}
    />
  );
}
function Person({ person, children }: React.PropsWithChildren<{ person: UserSummary }>) {
  const { navigate } = useApp();
  return (
    <Card>
      <View style={styles.row}>
        <Avatar uri={person.avatar.avatarUrl} name={person.displayName} />
        <View>
          <Txt>{person.displayName}</Txt>
          <Txt muted>@{person.username}</Txt>
          {person.location ? (
            <Txt muted>
              {person.location.districtName} · {person.location.provinceName}
            </Txt>
          ) : null}
        </View>
      </View>
      <Button
        secondary
        title="Profili gör"
        onPress={() => navigate({ name: 'profile', username: person.username })}
      />
      {children}
    </Card>
  );
}

export function SurveyPage() {
  return (
    <Query identity="survey-questions" load={survey.fetchSurveyQuestions}>
      {(data, refresh) => (
        <SurveyForm questions={data.questions} completed={data.completed} refresh={refresh} />
      )}
    </Query>
  );
}
function SurveyForm({
  questions,
  completed,
  refresh,
}: {
  questions: SurveyQuestion[];
  completed: boolean;
  refresh: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({}),
    [saved, setSaved] = useState(false);
  const { busy, run } = useAction();
  return (
    <>
      <Txt large translateText>
        Seni tanıyalım
      </Txt>
      {completed ? (
        <Card>
          <Txt translateText>Anketi tamamladın. İstersen yanıtlarını güncelleyebilirsin.</Txt>
        </Card>
      ) : null}
      {questions.map((question) => (
        <Card key={question.publicId}>
          <Txt large>{question.prompt}</Txt>
          <Txt muted>{question.helpText}</Txt>
          {question.options.map((option) => (
            <CheckboxField
              key={option.publicId}
              value={(answers[question.publicId] ?? []).includes(option.publicId)}
              disabled={busy}
              onChange={(selected) => {
                setSaved(false);
                setAnswers((old) => ({
                  ...old,
                  [question.publicId]:
                    question.kind === 'single_select'
                      ? selected
                        ? [option.publicId]
                        : []
                      : selected
                        ? [...(old[question.publicId] ?? []), option.publicId]
                        : (old[question.publicId] ?? []).filter((id) => id !== option.publicId),
                }));
              }}
            >
              {option.label}
            </CheckboxField>
          ))}
        </Card>
      ))}
      {saved ? (
        <Card>
          <Txt translateText>Yanıtların kaydedildi.</Txt>
        </Card>
      ) : null}
      <Button
        title="Yanıtları kaydet"
        disabled={busy || questions.some((q) => q.required && !answers[q.publicId]?.length)}
        onPress={() =>
          void run(async () => {
            await survey.submitSurveyAnswers(
              submitSurveyAnswersRequestSchema.parse({
                answers: questions
                  .filter((q) => answers[q.publicId]?.length)
                  .map((q) => ({
                    questionPublicId: q.publicId,
                    optionPublicIds: answers[q.publicId],
                  })),
              }),
            );
            setSaved(true);
            refresh();
          })
        }
      />
    </>
  );
}

const hoodNames: Record<string, readonly [string, string, string]> = {
  alert: ['Uyarı', 'Alert', 'Warnung'],
  lost: ['Kayıp / bulundu', 'Lost / found', 'Fundbüro'],
  outage: ['Kesinti', 'Outage', 'Ausfall'],
  question: ['Soru', 'Question', 'Frage'],
  help: ['Yardım', 'Help', 'Hilfe'],
  lend: ['Ödünç / bedava', 'Lend / give', 'Leihen / schenken'],
  trade: ['Usta / esnaf önerisi', 'Local recommendations', 'Handwerker empfehlen'],
  notice: ['Duyuru', 'Notice', 'Ankündigung'],
  petition: ['Ortak dilekçe', 'Petition', 'Petition'],
  meet: ['Buluşma', 'Meetup', 'Treffen'],
  poll: ['Anket', 'Poll', 'Umfrage'],
};
export function NeighborhoodPage() {
  const [category, setCategory] = useState<NeighborhoodCategory | ''>(''),
    [compose, setCompose] = useState(false);
  const { locale } = useLocale(),
    { navigate, user } = useApp();
  const labels = useFeatureCopy('neighborhoodLabels');
  const label = (key: string) => (labels as Record<string, string>)[key] ?? key;
  return (
    <Query
      identity="neighborhood-settings"
      load={() => api<NeighborhoodState>('/api/v1/neighborhood/settings')}
    >
      {(settings, refresh) => (
        <>
          <Txt large translateText>
            Mahallem
          </Txt>
          <Txt>
            {settings.district} · {settings.current?.name}
          </Txt>
          {settings.pending ? (
            <Card>
              <Txt>{settings.pending}</Txt>
            </Card>
          ) : null}
          <Query
            embedded
            identity="neighborhood-choices"
            load={() => api<NeighborhoodPlace[]>('/api/v1/neighborhood/choices')}
          >
            {(places) => (
              <NativeForm
                embedded
                title="Mahalle seçimi"
                fields={[
                  {
                    name: 'id',
                    label: 'Mahalle',
                    kind: 'select',
                    options: places.map((place) => ({
                      id: String(place.id),
                      name: `${place.name} · ${place.town}`,
                    })),
                  },
                  {
                    name: 'reason',
                    label: 'Değişiklik nedeni',
                    kind: 'textarea',
                    visible: () => !!settings.current,
                  },
                ]}
                initial={{ id: String(settings.current?.id ?? '') }}
                onSubmit={async (v) => {
                  await api('/api/v1/neighborhood/selection', {
                    method: 'POST',
                    body: {
                      id: Number(text(v, 'id')),
                      ...(settings.current ? { reason: text(v, 'reason') } : {}),
                    },
                  });
                  refresh();
                }}
              />
            )}
          </Query>
          <CurrentWeeklyQuestions />
          {settings.current && settings.eligible ? (
            <>
              <SelectField
                label="Kategori"
                value={category}
                options={[
                  { id: '', name: 'Tümü' },
                  ...neighborhoodCategories.map((c) => ({ id: c, name: label(c) })),
                ]}
                onChange={(id) => setCategory(id as NeighborhoodCategory | '')}
              />
              <Button title="Mahallende paylaş" onPress={() => setCompose(!compose)} />
              {compose ? (
                <NeighborhoodComposer
                  onSaved={() => {
                    setCompose(false);
                    refresh();
                  }}
                />
              ) : null}
              <Pages
                embedded
                identity={`neighborhood-feed/${settings.current.id}/${category}`}
                load={async (cursor) => {
                  const data = await api<NeighborhoodPost[]>(
                    `/api/v1/neighborhood/posts?limit=20${category ? `&category=${category}` : ''}${cursor ? `&cursor=${cursor}` : ''}`,
                  );
                  return {
                    items: data,
                    nextCursor: data.length === 20 ? data[data.length - 1]!.id : null,
                  };
                }}
                itemKey={(post) => post.id}
                empty="Mahallende henüz paylaşım yok."
                render={(post, reload) => (
                  <NeighborhoodPostCard post={post} label={label(post.category)} refresh={reload} />
                )}
              />
            </>
          ) : (
            <Card>
              <Txt translateText>Paylaşımlar için mahalle seçimini tamamla.</Txt>
            </Card>
          )}
        </>
      )}
    </Query>
  );
}
function NeighborhoodComposer({ onSaved }: { onSaved: () => void }) {
  const labels = useFeatureCopy('neighborhoodLabels');
  const [category, setCategory] = useState<NeighborhoodCategory>('question');
  const fields: FormSpec[] = [
    { name: 'title', label: 'Başlık', maxLength: 100 },
    { name: 'body', label: 'Açıklama', kind: 'textarea', maxLength: 1200 },
    ...neighborhoodFields[category].map((key) => ({
      name: key,
      label: (labels as Record<string, string>)[key] ?? key,
      ...(neighborhoodOptions[category]?.[key]
        ? {
            kind: 'select' as const,
            options: neighborhoodOptions[category]![key]!.map((value) => ({
              id: value,
              name: value,
            })),
          }
        : {}),
      hint:
        key === 'date'
          ? 'YYYY-MM-DD'
          : key === 'time'
            ? 'HH:mm'
            : key === 'when'
              ? 'YYYY-MM-DDTHH:mm'
              : undefined,
      maxLength: 120,
    })),
  ];
  return (
    <>
      <SelectField
        label="Paylaşım türü"
        value={category}
        onChange={(value) => setCategory(value as NeighborhoodCategory)}
        options={neighborhoodCategories.map((c) => ({
          id: c,
          name: (labels as Record<string, string>)[c] ?? c,
        }))}
      />
      <NativeForm
        embedded
        key={category}
        title="Mahallende paylaş"
        fields={fields}
        onSubmit={async (v) => {
          await api('/api/v1/neighborhood/posts', {
            method: 'POST',
            body: neighborhoodPostInput.parse({
              category,
              title: text(v, 'title'),
              body: text(v, 'body'),
              details: Object.fromEntries(
                neighborhoodFields[category].map((key) => [key, text(v, key)]),
              ),
            }),
          });
          onSaved();
        }}
      />
    </>
  );
}
export function NeighborhoodPostCard({
  post,
  label,
  refresh,
}: {
  post: NeighborhoodPost;
  label: string;
  refresh: () => void;
}) {
  const [replies, setReplies] = useState(false),
    { busy, run } = useAction(),
    { navigate } = useApp();
  const [choice, setChoice] = useState(post.choice),
    [counts, setCounts] = useState(post.counts);
  const responding = useRef(false);
  useEffect(() => {
    if (!responding.current) {
      setChoice(post.choice);
      setCounts(post.counts);
    }
  }, [post.choice, post.counts]);
  const respond = (next: number | null) =>
    void run(async () => {
      const previousChoice = choice,
        previousCounts = counts;
      responding.current = true;
      setChoice(next);
      setCounts(
        previousCounts.map((count, index) =>
          Math.max(0, count + (index === next ? 1 : 0) - (index === previousChoice ? 1 : 0)),
        ),
      );
      try {
        await api(`/api/v1/neighborhood/posts/${post.id}/response`, {
          method: 'POST',
          body: { choice: next },
        });
        refresh();
      } catch (error) {
        setChoice(previousChoice);
        setCounts(previousCounts);
        throw error;
      } finally {
        responding.current = false;
      }
    });
  return (
    <Card>
      <Txt muted>
        {label} · {dateTime(post.created)}
      </Txt>
      <Txt large>{post.title}</Txt>
      <Txt>{post.body}</Txt>
      <Button
        secondary
        title={post.name}
        onPress={() => navigate({ name: 'profile', username: post.username })}
      />
      {Object.entries(post.details)
        .filter(([, v]) => !!v)
        .map(([key, value]) => (
          <Txt key={key}>{value}</Txt>
        ))}
      {post.category === 'poll' ? (
        ['first', 'second', 'third']
          .filter((key) => post.details[key])
          .map((key, index) => (
            <Button
              key={key}
              secondary={choice !== index}
              disabled={busy}
              title={`${post.details[key]} · ${counts[index] ?? 0}`}
              onPress={() => respond(choice === index ? null : index)}
            />
          ))
      ) : ['help', 'lend', 'petition', 'meet'].includes(post.category) ? (
        <Button
          secondary={choice !== 0}
          disabled={busy}
          title={`${post.category === 'meet' ? (choice === 0 ? 'Katılıyorsun' : 'Katılıyorum') : post.category === 'petition' ? (choice === 0 ? 'Destekledin' : 'Destekliyorum') : choice === 0 ? 'Yardım teklif ettin' : 'Yardım teklif ediyorum'} · ${counts[0] ?? 0}`}
          onPress={() => respond(choice === 0 ? null : 0)}
        />
      ) : null}
      <Button secondary title={`Yanıtlar · ${post.replies}`} onPress={() => setReplies(!replies)} />
      {replies ? (
        <>
          <Pages
            embedded
            identity={`neighborhood-replies/${post.id}`}
            load={async (cursor) => {
              const items = await api<NeighborhoodReply[]>(
                `/api/v1/neighborhood/posts/${post.id}/replies${cursor ? `?cursor=${cursor}` : ''}`,
              );
              return {
                items,
                nextCursor: items.length === 30 ? items[items.length - 1]!.id : null,
              };
            }}
            itemKey={(item) => item.id}
            empty="Henüz yanıt yok."
            render={(reply) => (
              <Card>
                <Txt>{reply.name}</Txt>
                <Txt>{reply.body}</Txt>
                <Txt muted>{dateTime(reply.created)}</Txt>
              </Card>
            )}
          />
          <NativeForm
            embedded
            resetAfterSave
            title="Yanıt yaz"
            fields={[{ name: 'body', label: 'Yanıt', kind: 'textarea', maxLength: 600 }]}
            onSubmit={async (v) => {
              await api(`/api/v1/neighborhood/posts/${post.id}/replies`, {
                method: 'POST',
                body: { body: text(v, 'body') },
              });
              refresh();
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
