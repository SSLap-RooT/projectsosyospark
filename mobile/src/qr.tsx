import React, { useMemo, useRef, useState } from 'react';
import { Linking, Modal, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, Card, Txt, useTheme } from './ui';

export function QrCode({ value, size = 250 }: { value: string; size?: number }) {
  const code = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value, 'Byte');
    qr.make();
    return qr;
  }, [value]);
  const count = code.getModuleCount();
  let path = '';
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++) if (code.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  return (
    <View
      accessible
      accessibilityLabel="QR kod"
      style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 8 }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${count + 8} ${count + 8}`}>
        <Rect width={count + 8} height={count + 8} fill="#fff" />
        <Path d={path} fill="#000" />
      </Svg>
    </View>
  );
}

export function QrScanner({
  onScan,
  label = 'QR kod tara',
}: {
  onScan: (value: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false),
    [permission, request] = useCameraPermissions();
  const c = useTheme();
  const scanned = useRef(false);
  return (
    <>
      <Button
        secondary
        title={label}
        onPress={() => {
          scanned.current = false;
          setOpen(true);
        }}
      />
      <Modal visible={open} onRequestClose={() => setOpen(false)} animationType="slide">
        <View style={{ flex: 1, padding: 20, gap: 16, backgroundColor: c.bg }}>
          <Button secondary title="Kapat" onPress={() => setOpen(false)} />
          {open && permission?.granted ? (
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (scanned.current) return;
                scanned.current = true;
                setOpen(false);
                onScan(data);
              }}
            />
          ) : (
            <Card>
              <Txt translateText>
                Bilet ve etkinlik QR kodlarını okumak için kamera izni gerekiyor.
              </Txt>
              <Button
                title={
                  permission?.canAskAgain === false ? 'Kamera ayarlarını aç' : 'Kameraya izin ver'
                }
                onPress={() => {
                  if (permission?.canAskAgain === false) void Linking.openSettings();
                  else void request();
                }}
              />
            </Card>
          )}
        </View>
      </Modal>
    </>
  );
}
