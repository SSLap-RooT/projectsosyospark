import { requireOptionalNativeModule } from 'expo-modules-core';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import { useLocale } from './locale';
import { SafeFrame } from './safe-frame';
import { Button, Card, Txt, useTheme } from './ui';

const play = requireOptionalNativeModule<{
  check(): Promise<string>;
  openStore(): Promise<void>;
}>('SosyoSparkUpdates');
const storePage = 'https://play.google.com/store/apps/details?id=com.sosyospark.app';

const copy = {
  tr: {
    checking: 'Sürüm kontrol ediliyor…',
    required: 'Güncelleme gerekli',
    message: 'Devam etmek için SosyoSpark’ı Google Play’den güncelle.',
    update: 'Güncelle',
    unverified: 'Sürüm doğrulanamadı',
    help: 'İnternet bağlantını ve Google Play hesabını kontrol edip tekrar dene.',
    retry: 'Tekrar dene',
    store: 'Google Play’i aç',
    failed: 'Google Play açılamadı. Play Store’da SosyoSpark’ı ara.',
  },
  en: {
    checking: 'Checking version…',
    required: 'Update required',
    message: 'Update SosyoSpark on Google Play to continue.',
    update: 'Update',
    unverified: 'Could not verify your version',
    help: 'Check your internet connection and Google Play account, then try again.',
    retry: 'Try again',
    store: 'Open Google Play',
    failed: 'Could not open Google Play. Search for SosyoSpark in the Play Store.',
  },
  de: {
    checking: 'Version wird geprüft…',
    required: 'Update erforderlich',
    message: 'Aktualisiere SosyoSpark über Google Play, um fortzufahren.',
    update: 'Aktualisieren',
    unverified: 'Version konnte nicht bestätigt werden',
    help: 'Prüfe deine Internetverbindung und dein Google Play-Konto und versuche es erneut.',
    retry: 'Erneut versuchen',
    store: 'Google Play öffnen',
    failed: 'Google Play konnte nicht geöffnet werden. Suche im Play Store nach SosyoSpark.',
  },
};

type Status = 'checking' | 'current' | 'required' | 'unverified';

export function PlayUpdateGate({ children }: React.PropsWithChildren) {
  if (Platform.OS !== 'android' || __DEV__) return <>{children}</>;
  return <AndroidReleaseGate>{children}</AndroidReleaseGate>;
}

export function AndroidReleaseGate({ children }: React.PropsWithChildren) {
  const text = copy[useLocale().locale];
  const colors = useTheme();
  const [status, setStatus] = useState<Status>('checking');
  const [resuming, setResuming] = useState(false);
  const [storeFailed, setStoreFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = AppState.currentState !== 'background';
    let generation = 0;
    let required = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function check(resume = false) {
      if (!active || required) return;
      if (resume) setResuming(true);
      const request = ++generation;
      clearTimeout(timer);
      function finish(result: unknown) {
        if (request !== generation) return;
        ++generation;
        clearTimeout(timer);
        const next = result === 'current' || result === 'required' ? result : 'unverified';
        required = next === 'required';
        setStatus(next);
        setResuming(false);
        // A Play update replaces the package and restarts the process.
        if (!required) timer = setTimeout(check, next === 'current' ? 15 * 60_000 : 30_000);
      }
      timer = setTimeout(() => finish('unverified'), 12_000);
      Promise.resolve()
        .then(() => play?.check())
        .then(finish, () => finish('unverified'));
    }

    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (active) return;
        active = true;
        check(true);
      } else {
        active = false;
        ++generation;
        clearTimeout(timer);
      }
    });
    return () => {
      ++generation;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [attempt]);

  async function openStore() {
    setStoreFailed(false);
    if (play) {
      try {
        await play.openStore();
        return;
      } catch {
        // Fall back to the same listing if the Play Store app cannot open it.
      }
    }
    try {
      await Linking.openURL(storePage);
    } catch {
      setStoreFailed(true);
    }
  }

  const spinner = <ActivityIndicator color={colors.accent} accessibilityLabel={text.checking} />;
  if (status === 'current') {
    return (
      <>
        {children}
        {resuming && (
          <Modal visible onRequestClose={() => {}}>
            <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
              {spinner}
            </View>
          </Modal>
        )}
      </>
    );
  }
  return (
    <SafeFrame style={{ backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
          {status === 'checking' ? (
            spinner
          ) : (
            <Card>
              <Image
                source={require('../assets/sosyospark-logo.webp')}
                style={{ width: 52, height: 52 }}
                accessibilityLabel="SosyoSpark"
              />
              <Txt large>{text[status]}</Txt>
              <Txt muted>{status === 'required' ? text.message : text.help}</Txt>
              {status === 'unverified' && (
                <Button
                  title={text.retry}
                  onPress={() => {
                    setStatus('checking');
                    retry((count) => count + 1);
                  }}
                />
              )}
              <Button
                title={status === 'required' ? text.update : text.store}
                secondary={status !== 'required'}
                onPress={openStore}
              />
              {storeFailed && <Txt>{text.failed}</Txt>}
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeFrame>
  );
}
