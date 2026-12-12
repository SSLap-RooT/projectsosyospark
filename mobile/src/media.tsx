import React from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { createApiClient } from './api-client';
import { API_ORIGIN, expireFailedSession, getSession } from './runtime';
import { styles, Button, Txt } from './ui';
import { useRemoteMedia } from './remote-media';

const binaryApi = createApiClient({
  origin: API_ORIGIN,
  getSession,
  onUnauthorized: expireFailedSession,
  transport: expoFetch as unknown as typeof fetch,
});

export async function chooseMedia(video: boolean | 'video' = true) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: video === 'video' ? ['videos'] : video ? ['images', 'videos'] : ['images'],
    allowsMultipleSelection: false,
    quality: 1,
    exif: false,
  });
  return result.canceled ? null : (result.assets[0] ?? null);
}

export async function uploadMedia<T>(
  path: string,
  asset: { uri: string; mimeType?: string; fileName?: string | null },
  parse: (value: unknown) => T,
): Promise<T> {
  if (!/^(?:file|content):\/\//.test(asset.uri))
    throw new Error('Expected a local selected media file');
  const file = new File(asset.uri);
  const contentType = asset.mimeType ?? file.type;
  const suffix =
    contentType === 'image/jpeg'
      ? 'jpg'
      : contentType === 'image/png'
        ? 'png'
        : contentType === 'image/webp'
          ? 'webp'
          : contentType === 'video/mp4'
            ? 'mp4'
            : contentType === 'video/webm'
              ? 'webm'
              : 'bin';
  return binaryApi(
    path,
    {
      method: 'POST',
      timeoutMs: 300_000,
      upload: { body: file, contentType, filename: asset.fileName ?? `media.${suffix}` },
    },
    parse,
  );
}

export function NativeVideo({
  uri,
  story = false,
  local = false,
  style,
}: {
  uri: string;
  story?: boolean;
  local?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const selectedUri = local && /^(?:file|content):\/\//.test(uri) ? uri : undefined;
  const media = useRemoteMedia(selectedUri ? undefined : uri, 'video');
  const source = selectedUri ?? media.uri;
  if (!source)
    return (
      <View style={style ?? styles.image}>
        {media.failed ? (
          <>
            <Txt translateText>Video yüklenemedi.</Txt>
            <Button secondary title="Yeniden dene" onPress={media.retry} />
          </>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  return <VideoFile key={source} uri={source} story={story} style={style} />;
}
function VideoFile({
  uri,
  story,
  style,
}: {
  uri: string;
  story: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const player = useVideoPlayer(uri, (p) => {
    if (story) {
      p.muted = true;
      p.loop = true;
      p.play();
    }
  });
  return <VideoView player={player} nativeControls={!story} style={style ?? styles.image} />;
}
