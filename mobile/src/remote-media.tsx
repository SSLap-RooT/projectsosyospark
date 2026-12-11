import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View, type ImageProps } from 'react-native';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import * as Crypto from 'expo-crypto';
import { SvgXml } from 'react-native-svg';
import { API_ORIGIN, getSession } from './runtime';
import { checkedSvg, streamMedia } from './media-request';
import { useTheme } from './ui';

const MediaDirectory = createContext<{ directory: Directory | null; failed: boolean }>({
  directory: null,
  failed: false,
});
function removeCached(file: File | Directory) {
  try {
    if (file.exists) file.delete();
  } catch {
    /* A later session retries cache cleanup. */
  }
}
export function MediaSessionProvider({ children }: React.PropsWithChildren) {
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current: Directory | undefined;
    try {
      const root = new Directory(Paths.cache, 'sosyospark-private-media');
      // This provider is remounted for every account. Files from a previous process
      // are never reused; Android's ordinary Image cache must not hold private URLs.
      removeCached(root);
      root.create({ intermediates: true, idempotent: true });
      current = new Directory(root, Crypto.randomUUID());
      current.create();
      setDirectory(current);
    } catch {
      setFailed(true);
    }
    return () => {
      if (current) removeCached(current);
    };
  }, []);
  return (
    <MediaDirectory.Provider value={{ directory, failed }}>{children}</MediaDirectory.Provider>
  );
}

export function useRemoteMedia(
  value: string | null | undefined,
  kind: 'image' | 'video' = 'image',
) {
  const { directory, failed: directoryFailed } = useContext(MediaDirectory);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    value: string;
    uri?: string;
    svg?: string;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    if (!value || !directory) return;
    const controller = new AbortController();
    const file = new File(directory, `${Crypto.randomUUID()}.${kind === 'video' ? 'mp4' : 'img'}`);
    const timer = setTimeout(() => controller.abort(), kind === 'video' ? 180_000 : 30_000);
    let handle: ReturnType<File['open']> | undefined;
    let current = true,
      complete = false;
    setResult(null);
    void (async () => {
      const session = await getSession();
      controller.signal.throwIfAborted();
      file.create();
      handle = file.open(FileMode.ReadWrite);
      const contentType = await streamMedia({
        origin: API_ORIGIN,
        value,
        session,
        kind,
        signal: controller.signal,
        transport: expoFetch as unknown as typeof fetch,
        write: (bytes) => handle!.writeBytes(bytes),
      });
      handle.close();
      handle = undefined;
      const svg = contentType === 'image/svg+xml' ? checkedSvg(await file.text()) : undefined;
      complete = true;
      if (current && !controller.signal.aborted) setResult({ value, uri: file.uri, svg });
    })()
      .catch(() => {
        if (current) setResult({ value, failed: true });
      })
      .finally(() => {
        clearTimeout(timer);
        handle?.close();
        handle = undefined;
        if (!complete || controller.signal.aborted) removeCached(file);
      });
    return () => {
      current = false;
      controller.abort();
      clearTimeout(timer);
      if (complete) removeCached(file);
    };
  }, [directory, value, kind, retry]);
  const current = result?.value === value ? result : null;
  return {
    uri: current?.uri,
    svg: current?.svg,
    failed: current?.failed || directoryFailed,
    retry: () => setRetry((v) => v + 1),
  };
}

export function RemoteImage({
  uri,
  ...props
}: Omit<ImageProps, 'source'> & { uri?: string | null }) {
  const media = useRemoteMedia(uri);
  const [failedUri, setFailedUri] = useState<string>();
  const c = useTheme();
  if (media.svg && media.uri !== failedUri)
    return (
      <View style={props.style} accessibilityLabel={props.accessibilityLabel}>
        <SvgXml
          xml={media.svg}
          width="100%"
          height="100%"
          onError={() => setFailedUri(media.uri)}
        />
      </View>
    );
  if (media.uri && media.uri !== failedUri)
    return (
      <Image
        {...props}
        source={{ uri: media.uri }}
        onError={(event) => {
          setFailedUri(media.uri);
          props.onError?.(event);
        }}
      />
    );
  const failed = media.failed || Boolean(media.uri && media.uri === failedUri);
  return (
    <View
      style={[
        props.style,
        { alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg },
      ]}
    >
      {uri && !failed ? <ActivityIndicator color={c.accent} /> : null}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Görseli yeniden yükle"
          onPress={media.retry}
          style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: c.muted, fontSize: 12 }}>Yeniden dene</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Avatar({
  uri,
  name,
  size = 48,
  square = false,
}: {
  uri?: string | null;
  name: string;
  size?: number;
  square?: boolean;
}) {
  const c = useTheme();
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => v[0])
    .join('')
    .toLocaleUpperCase('tr');
  return uri ? (
    <RemoteImage
      uri={uri}
      accessibilityLabel={`${name} profil fotoğrafı`}
      style={{ width: size, height: size, borderRadius: square ? 8 : size / 2 }}
    />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: square ? 8 : size / 2,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: 'PlusJakartaSans', color: c.link, fontSize: size / 3 }}>
        {initials}
      </Text>
    </View>
  );
}
