import React from 'react';
import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Reserve system bars in the actual flex layout, including Android three-button navigation. */
export function SafeFrame({ children, style, ...props }: React.PropsWithChildren<ViewProps>) {
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[
        {
          flex: 1,
          minHeight: 0,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
