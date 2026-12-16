import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import {
  postEligibilityResponseSchema,
  type EligibleEvent,
  type PostEligibilityResponse,
} from '@sosyospark/contracts';
import { useApp } from './app-context';
import { useMessages } from './locale';
import { api } from './runtime';
import { Button, Txt, useTheme, useThemeControl } from './ui';
import { SelectedPostComposer } from './post-pages';
import { NativeNewsComposer } from './news-composer';
import { IconCalendar, IconChevronRight, IconClose, IconEdit, IconMegaphone } from './icons';

/** Native bottom sheet with the same choose → interest/event → editor flow as web. */
export function NativeShareSheet({
  onClose,
  markDraft,
  protectDraft,
  onSaved,
  busy,
}: {
  onClose: () => void;
  markDraft: (changed: boolean) => void;
  protectDraft: (leave: () => void) => void;
  onSaved: () => void;
  busy: boolean;
}) {
  const c = useTheme(),
    { dark } = useThemeControl(),
    m = useMessages(),
    { navigate } = useApp();
  const [stage, setStage] = useState<'choose' | 'free' | 'events' | 'news'>('choose'),
    [eligibility, setEligibility] = useState<PostEligibilityResponse | null>(null),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0);
  const [interest, setInterest] = useState<string | null>(null),
    [pending, setPending] = useState<string | null>(null),
    [event, setEvent] = useState<EligibleEvent | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    void api(
      '/api/v1/posts/eligibility',
      { signal: controller.signal },
      postEligibilityResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) setEligibility(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);
  const back = () => {
    if (event || interest) {
      setEvent(null);
      setInterest(null);
    } else setStage('choose');
  };
  const quota = eligibility
    ? m.feed.composeRemainingInterestPosts
        .replace(
          '{remaining}',
          String(Math.max(0, eligibility.interestPostsDailyLimit - eligibility.interestPostsToday)),
        )
        .replace('{max}', String(eligibility.interestPostsDailyLimit))
    : '';
  const choice = (
    kind: 'news' | 'events' | 'free',
    title: string,
    hint: string,
    Icon: typeof IconCalendar,
  ) => (
    <Pressable
      key={kind}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => setStage(kind)}
      style={[s.option, { borderColor: c.border }]}
    >
      <View style={[s.optionIcon, { backgroundColor: dark ? '#17344B' : '#E1F2FF' }]}>
        <Icon size={20} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.text, { color: c.text, fontWeight: '500' }]}>{title}</Text>
        <Text style={[s.hint, { color: c.muted }]}>{hint}</Text>
        {kind === 'free' ? <Text style={[s.hint, { color: c.muted }]}>{quota}</Text> : null}
      </View>
      <IconChevronRight size={18} color={c.accent} />
    </Pressable>
  );
  return (
    <View style={[s.panel, { backgroundColor: c.card }]}>
      <View style={[s.header, { borderColor: c.border }]}>
        {stage === 'choose' && !event && !interest ? (
          <Text style={[s.title, { color: c.text }]}>{m.feed.composeTitle}</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => protectDraft(back)}
            style={s.back}
          >
            <Txt>{event ? m.feed.composeBack : interest ? 'İlgi alanını değiştir' : 'Geri'}</Txt>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kapat"
          disabled={busy}
          onPress={onClose}
          style={[s.close, { backgroundColor: dark ? '#17344B' : '#E1F2FF' }]}
        >
          <IconClose size={20} color={c.text} />
        </Pressable>
      </View>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 24, paddingBottom: 24 }}
      >
        {stage === 'news' ? (
          <NativeNewsComposer onPublished={onSaved} />
        ) : error ? (
          <View style={{ gap: 12 }}>
            <Txt>{m.feed.loadError}</Txt>
            <Button secondary title={m.shell.retry} onPress={() => setAttempt((v) => v + 1)} />
          </View>
        ) : !eligibility ? (
          <ActivityIndicator accessibilityLabel={m.feed.checkingBody} color={c.accent} />
        ) : stage === 'choose' ? (
          <View style={{ gap: 12 }}>
            {choice(
              'news',
              'Haber paylaşımı',
              'İlindeki gelişmeleri kendi çekimlerinle duyur',
              IconMegaphone,
            )}
            {choice(
              'events',
              'Etkinlik paylaşımı',
              'Katılımın onaylanan etkinliklerden birini seç',
              IconCalendar,
            )}
            {choice('free', 'Serbest paylaşım', 'Bir ilgi alanını seçerek paylaş', IconEdit)}
          </View>
        ) : event || interest ? (
          <SelectedPostComposer
            key={event?.publicId ?? interest!}
            eligibility={eligibility}
            markDraft={markDraft}
            fixedTarget
            eventId={event?.publicId}
            interestId={interest ?? undefined}
            onSaved={onSaved}
          />
        ) : stage === 'free' ? (
          <View style={{ gap: 12 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <Txt>{m.feed.composeSelectInterest}</Txt>
              <Button
                secondary
                title={m.feed.composeManageInterests}
                onPress={() => {
                  onClose();
                  navigate({ name: 'interests' });
                }}
              />
            </View>
            <Txt muted>{quota}</Txt>
            {eligibility.interests.length ? (
              eligibility.interests.map((item) => (
                <Pressable
                  key={item.publicId}
                  accessibilityRole="radio"
                  accessibilityLabel={item.name}
                  accessibilityState={{
                    checked: pending === item.publicId,
                    disabled: eligibility.interestPostsToday >= eligibility.interestPostsDailyLimit,
                  }}
                  disabled={eligibility.interestPostsToday >= eligibility.interestPostsDailyLimit}
                  onPress={() => setPending(item.publicId)}
                  style={[
                    s.interest,
                    {
                      borderColor: c.border,
                      backgroundColor: pending === item.publicId ? c.bg : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      s.radio,
                      { borderColor: pending === item.publicId ? c.accent : c.muted },
                    ]}
                  >
                    {pending === item.publicId ? (
                      <View
                        style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent }}
                      />
                    ) : null}
                  </View>
                  <Text style={[s.text, { color: c.text, fontSize: 12, fontWeight: '600' }]}>
                    {item.name}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Txt muted>{m.feed.composeInterestSetup}</Txt>
            )}
            <Button
              title="Devam et"
              disabled={
                !pending || eligibility.interestPostsToday >= eligibility.interestPostsDailyLimit
              }
              onPress={() => setInterest(pending)}
            />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {!eligibility.events.length ? (
              <>
                <Txt large>{m.feed.composeEmptyTitle}</Txt>
                <Txt muted>{m.feed.composeEmptyBody}</Txt>
                <Button
                  title={m.feed.lockedCta}
                  onPress={() => {
                    onClose();
                    navigate({ name: 'events' });
                  }}
                />
              </>
            ) : (
              <>
                <Txt>{m.feed.composeSelectEvent}</Txt>
                {eligibility.events.map((item) => (
                  <Pressable
                    key={item.publicId}
                    accessibilityRole="button"
                    accessibilityLabel={item.title}
                    disabled={item.remainingPosts <= 0}
                    onPress={() => setEvent(item)}
                    style={[
                      s.option,
                      { borderColor: c.border, opacity: item.remainingPosts <= 0 ? 0.5 : 1 },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt>{item.title}</Txt>
                      <Txt muted>
                        {m.feed.composeRemainingPosts
                          .replace('{remaining}', String(item.remainingPosts))
                          .replace('{max}', String(item.maxPosts))}
                      </Txt>
                      <Txt muted>
                        {m.feed.composeRemainingFeed
                          .replace('{remaining}', String(item.remainingFeedPosts))
                          .replace('{max}', String(item.maxFeedPosts))}
                      </Txt>
                    </View>
                    <IconChevronRight size={18} color={c.accent} />
                  </Pressable>
                ))}
                <Txt muted>{m.feed.composeWindowHint}</Txt>
              </>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  panel: {
    maxHeight: '94%',
    paddingHorizontal: 24,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  header: {
    paddingVertical: 24,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: 'PlusJakartaSans', fontSize: 20, lineHeight: 24, fontWeight: '600' },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  option: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: 8,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: 'PlusJakartaSans', fontSize: 14, lineHeight: 23.8 },
  hint: { fontFamily: 'PlusJakartaSans', fontSize: 12, lineHeight: 20.4 },
  interest: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  radio: {
    width: 13,
    height: 13,
    borderWidth: 1,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
