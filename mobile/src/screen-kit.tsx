import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, RefreshControl, Text, View } from 'react-native';
import { errorMessage } from './api-client';
import { Button, Card, Txt, styles, useTheme } from './ui';
import { useMessages } from './locale';
import { appendUnique } from './profile-data';
import { AppContext } from './app-context';
import { useLiveUpdate, resourceMatches } from './live-updates';

/** Refresh/error/empty states shared by native pages; never renders API objects as UI. */
export function Query<T>({
  load,
  identity,
  children,
  embedded = false,
  fill = false,
  pollMs = 0,
}: {
  load: () => Promise<T>;
  identity: string;
  children: (data: T, refresh: () => void) => React.ReactNode;
  embedded?: boolean;
  fill?: boolean;
  pollMs?: number;
}) {
  const c = useTheme(),
    m = useMessages();
  const pushedRevision = useContext(AppContext)?.revision ?? 0;
  const [value, setValue] = useState<T | null>(null),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(true),
    [revision, setRevision] = useState(0);
  const loader = useRef(load);
  loader.current = load;
  const requestPending = useRef(false);
  const loadedIdentity = useRef(identity);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    requestPending.current = true;
    setBusy(true);
    setError(null);
    void loader
      .current()
      .then((next) => {
        if (active) {
          loadedIdentity.current = identity;
          setValue(next);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e);
          if (
            e &&
            typeof e === 'object' &&
            'status' in e &&
            [401, 403, 404, 410].includes(Number(e.status))
          )
            setValue(null);
        }
      })
      .finally(() => {
        if (active) {
          requestPending.current = false;
          setBusy(false);
        }
      });
    const timer =
      pollMs > 0
        ? setInterval(() => {
            if (!requestPending.current && AppState.currentState === 'active') refresh();
          }, pollMs)
        : undefined;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      active = false;
      if (timer) clearInterval(timer);
      listener.remove();
    };
  }, [identity, revision, pushedRevision, refresh, pollMs]);
  useLiveUpdate((event) => resourceMatches(identity, event), refresh);
  const content = (
    <>
      {error ? (
        <Card>
          <Txt>{errorMessage(error)}</Txt>
          <Button title={m.shell.retry} onPress={refresh} />
        </Card>
      ) : null}
      {busy && (value === null || loadedIdentity.current !== identity) ? (
        <ActivityIndicator color={c.accent} accessibilityLabel={m.infraLoading} />
      ) : null}
      {value !== null && loadedIdentity.current === identity ? children(value, refresh) : null}
    </>
  );
  return embedded ? (
    <View style={{ gap: 12, flex: fill ? 1 : undefined }}>{content}</View>
  ) : (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={refresh} tintColor={c.accent} />
      }
    >
      {content}
    </ScrollView>
  );
}

export function Pages<T>({
  load,
  identity,
  itemKey,
  render,
  empty,
  header,
  embedded = false,
  autoLoadMore = false,
  reloadKey = 0,
  prependItem,
}: {
  load: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>;
  identity: string;
  itemKey: (item: T) => string;
  render: (item: T, refresh: () => void) => React.ReactNode;
  empty: string;
  header?: React.ReactNode;
  embedded?: boolean;
  autoLoadMore?: boolean;
  reloadKey?: number;
  prependItem?: T | null;
}) {
  const c = useTheme(),
    m = useMessages();
  const pushedRevision = useContext(AppContext)?.revision ?? 0;
  const [items, setItems] = useState<T[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const refs = useRef({ load, itemKey });
  refs.current = { load, itemKey };
  const generation = useRef(0),
    pending = useRef(false),
    pendingMore = useRef(false),
    pageDepth = useRef(1);
  const loadedIdentity = useRef(identity);
  const identityChanged = loadedIdentity.current !== identity;
  const refresh = () => setRevision((v) => v + 1);
  const fetchPage = async (next: string | undefined, current: number) => {
    if (pending.current) return;
    pending.current = true;
    pendingMore.current = !!next;
    setBusy(true);
    setError(null);
    try {
      let page = await refs.current.load(next);
      if (!next && pageDepth.current > 1) {
        let depth = 1;
        const seen = new Set<string>();
        while (depth < pageDepth.current && page.nextCursor && !seen.has(page.nextCursor)) {
          seen.add(page.nextCursor);
          const more = await refs.current.load(page.nextCursor);
          page = {
            items: appendUnique(page.items, more.items, refs.current.itemKey),
            nextCursor: more.nextCursor,
          };
          depth++;
        }
      }
      if (current !== generation.current) return;
      if (next) pageDepth.current++;
      loadedIdentity.current = identity;
      setItems((old) => (next ? appendUnique(old, page.items, refs.current.itemKey) : page.items));
      setCursor(next && page.nextCursor === next ? null : page.nextCursor);
    } catch (e) {
      if (current === generation.current) {
        setError(e);
        if (
          e &&
          typeof e === 'object' &&
          'status' in e &&
          [401, 403, 404, 410].includes(Number(e.status))
        ) {
          setItems([]);
          setCursor(null);
        }
      }
    } finally {
      if (current === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  useEffect(() => {
    const current = ++generation.current;
    pending.current = false;
    if (loadedIdentity.current !== identity) {
      setItems([]);
      setCursor(null);
      pageDepth.current = 1;
    }
    void fetchPage(undefined, current);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      generation.current++;
      listener.remove();
    };
  }, [identity, revision, pushedRevision, reloadKey]);
  useEffect(() => {
    if (prependItem && loadedIdentity.current === identity)
      setItems((old) => appendUnique([prependItem], old, refs.current.itemKey));
  }, [prependItem, identity]);
  useLiveUpdate((event) => resourceMatches(identity, event), refresh);
  const content = (
    <>
      {header}
      {error ? (
        <Card>
          <Txt>{errorMessage(error)}</Txt>
          <Button
            title={m.shell.retry}
            onPress={() => {
              if (items.length && cursor) void fetchPage(cursor, generation.current);
              else refresh();
            }}
          />
        </Card>
      ) : null}
      {!identityChanged
        ? items.map((item) => (
            <React.Fragment key={itemKey(item)}>{render(item, refresh)}</React.Fragment>
          ))
        : null}
      {!busy && !error && !items.length ? (
        <Card>
          <Txt muted>{empty}</Txt>
        </Card>
      ) : null}
      {busy && (!items.length || pendingMore.current) ? (
        <ActivityIndicator color={c.accent} />
      ) : null}
      {cursor && !identityChanged && !autoLoadMore ? (
        <Button
          secondary
          disabled={busy}
          title={m.feed.loadMore}
          onPress={() => void fetchPage(cursor, generation.current)}
        />
      ) : null}
    </>
  );
  return embedded ? (
    <View style={{ gap: 12 }}>{content}</View>
  ) : (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      onScroll={
        autoLoadMore
          ? ({ nativeEvent }) => {
              const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
              if (
                !error &&
                !identityChanged &&
                cursor &&
                contentOffset.y + layoutMeasurement.height >= contentSize.height - 240
              )
                void fetchPage(cursor, generation.current);
            }
          : undefined
      }
      maintainVisibleContentPosition={autoLoadMore ? { minIndexForVisible: 0 } : undefined}
      accessibilityLabel={autoLoadMore ? m.feed.title : undefined}
      scrollEventThrottle={autoLoadMore ? 100 : undefined}
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={refresh} tintColor={c.accent} />
      }
    >
      {content}
    </ScrollView>
  );
}

export function Tabs<T extends string>({
  value,
  items,
  onChange,
}: {
  value: T;
  items: readonly { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6 }}
      accessibilityRole="tablist"
    >
      {items.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => onChange(item.id)}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === item.id }}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            justifyContent: 'center',
            borderRadius: 22,
            backgroundColor: value === item.id ? c.border : c.card,
          }}
        >
          <Text
            style={{
              fontFamily: 'PlusJakartaSans',
              color: value === item.id ? c.link : c.muted,
              fontSize: 13,
            }}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
