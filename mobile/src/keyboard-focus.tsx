import React, {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { Keyboard, ScrollView as NativeScrollView, type ScrollViewProps } from 'react-native';

const Focus = createContext<(target: number) => void>(() => {});
export const useKeyboardFocus = () => useContext(Focus);
export const KeyboardScrollView = forwardRef<
  React.ComponentRef<typeof NativeScrollView>,
  ScrollViewProps
>((props, ref) => {
  const scroll = useRef<React.ComponentRef<typeof NativeScrollView>>(null),
    target = useRef<number | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useImperativeHandle(ref, () => scroll.current!, []);
  const reveal = () => {
    if (props.horizontal || target.current === null) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (target.current !== null)
        scroll.current?.scrollResponderScrollNativeHandleToKeyboard(target.current, 28, true);
    }, 80);
  };
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', reveal);
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      target.current = null;
    });
    return () => {
      shown.remove();
      hidden.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [props.horizontal]);
  return (
    <Focus.Provider
      value={(next) => {
        target.current = next;
        reveal();
      }}
    >
      <NativeScrollView
        {...props}
        ref={scroll}
        keyboardShouldPersistTaps={props.keyboardShouldPersistTaps ?? 'handled'}
        onLayout={(event) => {
          props.onLayout?.(event);
          if (Keyboard.isVisible()) reveal();
        }}
      />
    </Focus.Provider>
  );
});
KeyboardScrollView.displayName = 'KeyboardScrollView';
