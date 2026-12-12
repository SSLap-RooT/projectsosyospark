import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { KeyboardScrollView } from './keyboard-focus';
import { SafeFrame } from './safe-frame';
import { IconClose } from './icons';
import { useTheme } from './ui';

/** A portal keeps options visible even when their post is clipped by a scrolling feed. */
export function ActionSheet({
  visible,
  title,
  onClose,
  children,
}: React.PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  const c = useTheme();
  return (
    <Modal
      visible={visible}
      statusBarTranslucent
      navigationBarTranslucent
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeFrame style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <KeyboardAvoidingView
            style={{ flex: 1, justifyContent: 'flex-end' }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pencereyi kapat"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <View
              accessibilityViewIsModal
              style={{ maxHeight: '85%', backgroundColor: c.card, borderRadius: 16, padding: 16 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ flex: 1, color: c.text, fontSize: 17, fontWeight: '600' }}>
                  {title}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  onPress={onClose}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <IconClose size={22} color={c.text} />
                </Pressable>
              </View>
              <KeyboardScrollView
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
              >
                {children}
              </KeyboardScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeFrame>
      </SafeAreaProvider>
    </Modal>
  );
}
