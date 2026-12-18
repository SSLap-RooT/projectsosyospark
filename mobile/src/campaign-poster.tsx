import React, { useState } from 'react';
import { RemoteImage } from './remote-media';
import { useTheme } from './ui';
export function CampaignPoster({
  uri,
  title,
  compact = false,
}: {
  uri: string;
  title: string;
  compact?: boolean;
}) {
  const c = useTheme();
  const [ratio, setRatio] = useState(1.5);
  return (
    <RemoteImage
      uri={uri}
      accessibilityLabel={title}
      resizeMode="contain"
      onLoad={({ nativeEvent: { source } }) => {
        if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
      }}
      style={{
        width: '100%',
        aspectRatio: Math.min(2.4, Math.max(compact ? 1.1 : 0.68, ratio)),
        maxHeight: compact ? 280 : 520,
        backgroundColor: c.bg,
        borderRadius: 14,
      }}
    />
  );
}
