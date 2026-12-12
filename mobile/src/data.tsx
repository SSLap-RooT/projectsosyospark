import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, View } from 'react-native';
import { api } from './runtime';
import { errorMessage } from './api-client';
import { Button, Card, Txt, styles, useTheme } from './ui';

export function DataResource<T>({
  path,
  parse,
  children,
  interval = 0,
  revision = 0,
  embedded = false,
}: {
  path: string;
  parse: (value: unknown) => T;
  children: (data: T, refresh: () => void) => React.ReactNode;
  interval?: number;
  revision?: number;
  embedded?: boolean;
}) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState<unknown>(null),
    [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const parser = useRef(parse);
  const loadedPath = useRef(path);
  parser.current = parse;
  const theme = useTheme();
  useEffect(() => {
    setError(null);
    setLoading(true);
    const controller = new AbortController();
    let current = true;
    const load = async () => {
      if (AppState.currentState !== 'active') return;
      try {
        const value = await api(path, { signal: controller.signal }, parser.current);
        if (current) {
          loadedPath.current = path;
          setData(value);
          setError(null);
        }
      } catch (e) {
        if (current) {
          setError(e);
          if (
            e &&
            typeof e === 'object' &&
            'status' in e &&
            [401, 403, 404, 410].includes(Number(e.status))
          )
            setData(null);
        }
      } finally {
        if (current) setLoading(false);
      }
    };
    void load();
    const timer = interval
      ? setInterval(() => {
          void load();
        }, interval)
      : undefined;
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      current = false;
      controller.abort();
      if (timer) clearInterval(timer);
      active.remove();
    };
  }, [path, reload, revision, interval]);
  const refresh = () => {
    setLoading(true);
    setReload((v) => v + 1);
  };
  const content = (
    <>
      {error ? (
        <Card>
          <Txt>{errorMessage(error)}</Txt>
          <Button title="Yeniden dene" onPress={refresh} />
        </Card>
      ) : null}
      {data !== null && loadedPath.current === path ? (
        children(data, refresh)
      ) : loading ? (
        <ActivityIndicator accessibilityLabel="Yükleniyor" color={theme.accent} />
      ) : null}
    </>
  );
  return embedded ? (
    <View style={{ gap: 12 }}>{content}</View>
  ) : (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={theme.accent} />
      }
    >
      {content}
    </ScrollView>
  );
}
