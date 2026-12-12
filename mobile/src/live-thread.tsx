import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  View,
  type ScrollView as NativeScrollView,
} from 'react-native';
import { KeyboardScrollView } from './keyboard-focus';
import { api } from './runtime';
import { useApp } from './app-context';
import { mergeThread } from './thread-state';
import { Button, Card, Txt, styles, useTheme } from './ui';
import { errorMessage } from './api-client';
import { useLiveUpdate } from './live-updates';

export function LiveThread<T extends { publicId: string; createdAt: string }>({
  path,
  parse,
  render,
  composer,
  read,
  messagePath,
}: {
  path: string;
  messagePath?: string;
  parse: (body: unknown) => { messages: T[]; nextCursor: string | null };
  render: (message: T, refresh: () => Promise<void>) => React.ReactNode;
  composer: (refresh: () => Promise<void>) => React.ReactNode;
  read: (latest: T | undefined) => Promise<unknown>;
}) {
  const { revision } = useApp(),
    c = useTheme();
  const [messages, setMessages] = useState<T[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(true);
  const refs = useRef({ parse, read });
  refs.current = { parse, read };
  const activePath = useRef(path),
    generation = useRef(0),
    headPending = useRef(false),
    morePending = useRef(false),
    initialized = useRef(false),
    readId = useRef<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof NativeScrollView>>(null),
    atBottom = useRef(true),
    keepPosition = useRef<{ height: number; y: number } | null>(null),
    measured = useRef({ height: 0, y: 0 });
  const load = async (older = false) => {
    if (
      AppState.currentState !== 'active' ||
      (older && (!cursor || morePending.current)) ||
      (!older && headPending.current)
    )
      return;
    const current = generation.current,
      pending = older ? morePending : headPending;
    pending.current = true;
    setBusy(true);
    try {
      const data = await api(
        messagePath ??
          `${path}/messages?limit=40${older && cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
        {},
        refs.current.parse,
      );
      if (current !== generation.current) return;
      if (older) keepPosition.current = { ...measured.current };
      setMessages((previous) => mergeThread(previous, data.messages));
      if (older || !initialized.current) setCursor(data.nextCursor);
      initialized.current = true;
      activePath.current = path;
      setError(null);
      const latest = [...data.messages].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      )[0];
      if (!older && latest && latest.publicId !== readId.current) {
        await refs.current.read(latest);
        if (current === generation.current) readId.current = latest.publicId;
      }
    } catch (e) {
      if (current === generation.current) {
        setError(e);
        if (
          e &&
          typeof e === 'object' &&
          'status' in e &&
          [401, 403, 404].includes(Number(e.status))
        )
          setMessages([]);
      }
    } finally {
      if (current === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    generation.current++;
    initialized.current = false;
    headPending.current = false;
    morePending.current = false;
    readId.current = null;
    setMessages([]);
    setCursor(null);
    atBottom.current = true;
    void loader.current();
    const timer = setInterval(() => void loader.current(), 3000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loader.current();
    });
    return () => {
      generation.current++;
      clearInterval(timer);
      listener.remove();
    };
  }, [path]);
  useEffect(() => {
    void loader.current();
  }, [revision]);
  useLiveUpdate(
    (event) => /^(message|dm|group_chat)\./.test(event.type),
    () => void loader.current(),
  );
  const refresh = async () => {
    await loader.current();
  };
  return (
    <View style={{ flex: 1 }}>
      <KeyboardScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        onScroll={(event) => {
          const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
          measured.current.y = contentOffset.y;
          atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 90;
        }}
        scrollEventThrottle={100}
        onContentSizeChange={(_, height) => {
          measured.current.height = height;
          if (keepPosition.current) {
            scroll.current?.scrollTo({
              y: Math.max(0, height - keepPosition.current.height + keepPosition.current.y),
              animated: false,
            });
            keepPosition.current = null;
          } else if (atBottom.current) scroll.current?.scrollToEnd({ animated: false });
        }}
      >
        {error ? (
          <Card>
            <Txt>{errorMessage(error)}</Txt>
            <Button title="Yeniden dene" onPress={() => void refresh()} />
          </Card>
        ) : null}
        {cursor ? (
          <Button
            secondary
            title="Önceki mesajlar"
            disabled={busy}
            onPress={() => void loader.current(true)}
          />
        ) : null}
        {activePath.current === path
          ? messages.map((message) => (
              <React.Fragment key={message.publicId}>{render(message, refresh)}</React.Fragment>
            ))
          : null}
        {busy && !initialized.current ? <ActivityIndicator color={c.accent} /> : null}
      </KeyboardScrollView>
      <View style={{ padding: 10, backgroundColor: c.card }}>{composer(refresh)}</View>
    </View>
  );
}
