import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextStyle,
} from 'react-native';
import Svg, {
  Defs,
  Image as SvgImage,
  LinearGradient,
  Path,
  Pattern,
  Rect,
  Stop,
} from 'react-native-svg';
import type {
  PassportAttendance,
  PassportBadge,
  PublicPassportResponse,
} from '@sosyospark/contracts';
import { Avatar, RemoteImage } from './remote-media';
import { useTheme } from './ui';
import { parseDateValue } from './date-value';

type Identity = PublicPassportResponse['profile'] & {
  username?: string;
  birthDate?: string | null;
  province?: string | null;
  district?: string | null;
};
const ink = '#514039',
  gold = '#D2B37B',
  paper = '#F0E6D8';
const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
export function passportDate(value: string) {
  return (
    parseDateValue(value)?.toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Europe/Istanbul',
    }) ?? 'Belirtilmedi'
  );
}
export function attendancePages(attendance: PassportAttendance[]) {
  return Array.from({ length: Math.max(1, Math.ceil(attendance.length / 3)) }, (_, index) =>
    attendance.slice(index * 3, index * 3 + 3),
  );
}
export function latestBadges(badges: PassportBadge[]) {
  return [...badges].sort((a, b) => b.earnedAt.localeCompare(a.earnedAt)).slice(0, 12);
}
export function PassportHeading({ shared = false }: { shared?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text
        style={{
          fontFamily: 'PlusJakartaSans',
          color: c.text,
          fontSize: 23,
          lineHeight: 27.6,
          fontWeight: '600',
        }}
      >
        SosyoSpark Sosyal Pasaportu
      </Text>
      <Text
        style={{ fontFamily: 'PlusJakartaSans', color: c.muted, fontSize: 14, lineHeight: 23.8 }}
      >
        {shared
          ? 'Resmi belge değildir. Sahibinin izniyle paylaşılmıştır.'
          : 'Resmi belge değildir. SosyoSpark içindeki sosyal yolculuğunun dijital koleksiyonudur.'}
      </Text>
    </View>
  );
}
function BookText({
  children,
  size = 14,
  color = ink,
  style,
}: React.PropsWithChildren<{ size?: number; color?: string; style?: TextStyle }>) {
  return (
    <Text
      style={[
        {
          fontFamily: serif,
          fontSize: size,
          lineHeight: size * 1.7,
          color,
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
function Spark({ size = 90, color = gold }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path
        fill={color}
        d="M47 12c-5 22-22 17-26 36-5 23 29 20 34 35 10-25-29-24-24-43 4 13 38 12 40 32C91 37 40 42 47 12Z M73 0c0 13-5 18-17 20 12 1 17 6 17 18 2-12 7-17 18-18C80 18 75 13 73 0Z"
      />
    </Svg>
  );
}
export function PassportTexture({ security = false }: { security?: boolean }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Svg
        testID="passport-texture"
        width="100%"
        height="100%"
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
      >
        <Defs>
          <Pattern id={`${id}grain`} width={145} height={145} patternUnits="userSpaceOnUse">
            <SvgImage href={require('../assets/passport-grain.png')} width={145} height={145} />
          </Pattern>
          <Pattern id={`${id}security`} width={190} height={190} patternUnits="userSpaceOnUse">
            <SvgImage href={require('../assets/passport-security.png')} width={190} height={190} />
          </Pattern>
          <LinearGradient id={`${id}wash`} x1="0%" y1="0%" x2="100%" y2="35%">
            <Stop offset="0" stopColor="#FFF9EF" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#F0E6D8" stopOpacity={0.33} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id}grain)`} />
        {security ? (
          <>
            <Rect width="100%" height="100%" fill={`url(#${id}security)`} />
            <Rect width="100%" height="100%" fill={`url(#${id}wash)`} />
          </>
        ) : null}
      </Svg>
    </View>
  );
}

/** Same cover, identity, badge and paged attendance book as the mobile website. */
export function PassportBook({
  profile,
  badges,
  attendance,
}: {
  profile: Identity;
  badges: PassportBadge[];
  attendance: PassportAttendance[];
}) {
  const { width } = useWindowDimensions();
  const [opened, setOpened] = useState(false),
    [position, setPosition] = useState(0),
    [busy, setBusy] = useState(false),
    [phase, setPhase] = useState<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const motion = useRef(new Animated.Value(0)).current,
    cover = useRef(new Animated.Value(0)).current;
  const locked = useRef(false),
    reduced = useRef(false),
    mounted = useRef(true),
    touch = useRef<{ x: number; y: number } | null>(null);
  const pages = attendancePages(attendance),
    total = 2 + pages.length;
  useEffect(() => {
    mounted.current = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        reduced.current = value;
      })
      .catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      reduced.current = value;
    });
    return () => {
      mounted.current = false;
      listener.remove();
      motion.stopAnimation();
      cover.stopAnimation();
    };
  }, [motion, cover]);
  const finish = () => {
    locked.current = false;
    if (mounted.current) setBusy(false);
  };
  const open = () => {
    if (locked.current || opened) return;
    locked.current = true;
    setBusy(true);
    setPosition(0);
    setOpened(true);
    setPhase('opening');
  };
  const close = () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setPosition(0);
    setPhase('closing');
  };
  // Start after the visible cover and its native animation node have committed.
  // The cover remains mounted across all phases, so closing never animates a detached node.
  useEffect(() => {
    if (phase !== 'opening' && phase !== 'closing') return;
    const opening = phase === 'opening';
    const animation = Animated.timing(cover, {
      toValue: opening ? 1 : 0,
      duration: reduced.current ? 0 : 850,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!mounted.current || !finished) return;
      if (!opening) setOpened(false);
      setPhase(opening ? 'open' : 'closed');
      finish();
    });
    return () => animation.stop();
  }, [phase, cover]);
  const turn = (direction: number) => {
    const next = position + direction;
    if (!opened || locked.current || next < 0 || next >= total) return;
    locked.current = true;
    setBusy(true);
    Animated.timing(motion, {
      toValue: direction,
      duration: reduced.current ? 0 : 550,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!mounted.current || !finished) {
        finish();
        return;
      }
      setPosition(next);
      motion.setValue(-direction);
      Animated.timing(motion, {
        toValue: 0,
        duration: reduced.current ? 0 : 550,
        useNativeDriver: true,
      }).start(finish);
    });
  };
  const control = (label: string, action: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={action}
      style={[s.control, { opacity: busy || disabled ? 0.5 : 1 }]}
    >
      <BookText size={14}>{label}</BookText>
    </Pressable>
  );
  const term = (label: string, value: string) => (
    <View key={label}>
      <BookText size={11} color="#78644E" style={{ marginBottom: 4 }}>
        {label}
      </BookText>
      <BookText style={{ marginBottom: 14 }}>{value || 'Belirtilmedi'}</BookText>
    </View>
  );
  return (
    <View>
      <View style={s.stage}>
        <View
          onTouchStart={(e) => {
            touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const dx = e.nativeEvent.pageX - start.x,
              dy = e.nativeEvent.pageY - start.y;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              if (!opened && dx < 0) open();
              else turn(dx < 0 ? 1 : -1);
            }
          }}
          onTouchCancel={() => {
            touch.current = null;
          }}
          style={[
            s.binding,
            {
              width: '100%',
              maxWidth: opened ? 390 : 340,
              transform: opened
                ? []
                : [{ perspective: 1900 }, { rotate: '-3deg' }, { rotateY: '-7deg' }],
            },
          ]}
        >
          <View pointerEvents="none" style={s.bindingCover} />
          {opened ? (
            <Animated.View
              accessibilityLabel={`${position === 0 ? 'Kişisel bilgiler' : position === 1 ? 'Rozetlerim' : 'Etkinlik izlerim'}, sayfa ${position + 1}`}
              accessibilityState={{ busy }}
              style={[
                s.page,
                {
                  paddingHorizontal: width < 359 ? 16 : 24,
                  transform: [
                    { perspective: 3000 },
                    {
                      rotateY: motion.interpolate({
                        inputRange: [-1, 0, 1],
                        outputRange: ['90deg', '0deg', '-90deg'],
                      }),
                    },
                  ],
                },
              ]}
            >
              <PassportTexture security />
              {position === 0 ? (
                <>
                  <View style={s.heading}>
                    <Spark size={32} color="#967448" />
                    <View>
                      <BookText
                        size={width < 359 ? 17 : 20}
                        style={{ letterSpacing: 1, fontWeight: '600', lineHeight: 24 }}
                      >
                        SOSYOSPARK
                      </BookText>
                      <BookText
                        size={13}
                        style={{
                          letterSpacing: 4,
                          marginTop: 4,
                          lineHeight: 15.6,
                          fontWeight: '600',
                        }}
                      >
                        PASAPORTUM
                      </BookText>
                    </View>
                  </View>
                  <BookText size={10} style={{ letterSpacing: 1, marginVertical: 26 }}>
                    {'İYİ İNSANLAR.\nDAHA PARLAK YARINLAR.'}
                  </BookText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: width < 359 ? 10 : 16,
                    }}
                  >
                    <View
                      style={{
                        width: width < 359 ? 65 : 85,
                        height: 120,
                        backgroundColor: '#DED5C8',
                        borderWidth: 1,
                        borderColor: '#B9A48B',
                        overflow: 'hidden',
                        justifyContent: 'center',
                      }}
                    >
                      {profile.avatarUrl ? (
                        <RemoteImage
                          uri={profile.avatarUrl}
                          style={{ width: '100%', height: '100%' }}
                        />
                      ) : (
                        <Avatar
                          name={profile.displayName || 'SosyoSpark üyesi'}
                          size={width < 359 ? 65 : 85}
                          square
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      {term('Ad Soyad', profile.displayName)}
                      {profile.username ? term('Kullanıcı Adı', `@${profile.username}`) : null}
                      {'birthDate' in profile
                        ? term(
                            'Doğum Tarihi',
                            profile.birthDate ? passportDate(profile.birthDate) : 'Belirtilmedi',
                          )
                        : null}
                      {'province' in profile
                        ? term(
                            'İl / İlçe',
                            [profile.province, profile.district].filter(Boolean).join(' / '),
                          )
                        : null}
                      {term('Üyelik Tarihi', passportDate(profile.memberSince))}
                    </View>
                  </View>
                  <BookText
                    size={22}
                    color="#927955"
                    style={{
                      fontStyle: 'italic',
                      textAlign: 'right',
                      marginTop: 36,
                      marginHorizontal: 4,
                    }}
                  >
                    {'Her yolculuk\nbir insanla başlar.'}
                  </BookText>
                </>
              ) : position === 1 ? (
                <>
                  <BookText size={19} style={s.sectionTitle}>
                    ✦ ROZETLERİM
                  </BookText>
                  <BookText size={12} style={{ marginBottom: 22 }}>
                    Son kazanılan {Math.min(12, badges.length)} gerçek rozet
                  </BookText>
                  {badges.length ? (
                    <View
                      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 9, rowGap: 16 }}
                    >
                      {latestBadges(badges).map((badge) => (
                        <View key={badge.slug} style={{ width: '30%', alignItems: 'center' }}>
                          {badge.iconUrl ? (
                            <RemoteImage
                              uri={badge.iconUrl}
                              resizeMode="contain"
                              style={{ width: 36, height: 36 }}
                            />
                          ) : (
                            <View style={s.badgeSymbol}>
                              <BookText size={24} color="#967448">
                                ✦
                              </BookText>
                            </View>
                          )}
                          <BookText
                            size={12}
                            style={{
                              textAlign: 'center',
                              fontWeight: '600',
                              lineHeight: 15,
                              marginTop: 7,
                              marginBottom: 4,
                            }}
                          >
                            {badge.title}
                          </BookText>
                          <BookText size={10}>{passportDate(badge.earnedAt)}</BookText>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <BookText>Henüz kazanılmış rozet yok.</BookText>
                  )}
                </>
              ) : (
                <>
                  <BookText size={19} style={s.sectionTitle}>
                    ✦ ETKİNLİK İZLERİM
                  </BookText>
                  <BookText size={12} style={{ marginBottom: 22 }}>
                    Her damga, doğrulanmış bir katılım.
                  </BookText>
                  {pages[position - 2]?.length ? (
                    <View style={{ gap: 20, paddingHorizontal: 5 }}>
                      {pages[position - 2]!.map((entry, index) => {
                        const color = ['#31566E', '#904E48', '#3F654D'][index]!;
                        return (
                          <View
                            key={`${position}/${index}`}
                            style={{
                              borderWidth: 3,
                              borderColor: color,
                              padding: 12,
                              alignItems: 'center',
                              borderRadius: index === 1 ? 42 : 0,
                              transform: [{ rotate: ['-2deg', '2deg', '-1deg'][index]! }],
                            }}
                          >
                            <BookText size={8} color={color} style={{ letterSpacing: 1 }}>
                              SOSYOSPARK · KATILIM MÜHRÜ
                            </BookText>
                            <BookText
                              size={16}
                              color={color}
                              style={{
                                lineHeight: 20,
                                fontWeight: '600',
                                textAlign: 'center',
                                marginVertical: 7,
                              }}
                            >
                              {entry.title}
                            </BookText>
                            <BookText size={12} color={color}>
                              {passportDate(entry.startsAt)}
                            </BookText>
                            {entry.venueName ? (
                              <BookText size={12} color={color}>
                                {entry.venueName}
                              </BookText>
                            ) : null}
                            {entry.province ? (
                              <BookText size={12} color={color} style={{ fontWeight: '600' }}>
                                {[entry.province, entry.district].filter(Boolean).join(' / ')}
                              </BookText>
                            ) : null}
                            <BookText size={9} color={color} style={{ marginTop: 7 }}>
                              Doğrulandı · {passportDate(entry.verifiedAt)}
                            </BookText>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <BookText>Henüz doğrulanmış etkinlik katılımı yok.</BookText>
                  )}
                </>
              )}
              <View style={s.footer}>
                <BookText size={9} style={{ letterSpacing: 1 }}>
                  KEŞFET · BAĞLAN · PAYLAŞ
                </BookText>
                <BookText size={9}>{String(position + 1).padStart(2, '0')}</BookText>
              </View>
            </Animated.View>
          ) : (
            <View style={{ aspectRatio: 0.7 }} />
          )}
          <Animated.View
            testID="passport-cover-motion"
            pointerEvents={phase === 'closed' ? 'auto' : 'none'}
            accessibilityElementsHidden={phase !== 'closed'}
            importantForAccessibility={phase === 'closed' ? 'auto' : 'no-hide-descendants'}
            renderToHardwareTextureAndroid
            needsOffscreenAlphaCompositing
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: phase === 'open' ? 0 : 1,
                transformOrigin: 'left center',
                backfaceVisibility: 'hidden',
                transform: [
                  { perspective: 3000 },
                  {
                    rotateY: cover.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '-180deg'],
                    }),
                  },
                ],
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="SosyoSpark pasaportunu aç"
              accessibilityState={{ expanded: opened, disabled: busy }}
              disabled={busy}
              onPress={open}
              style={s.cover}
            >
              <PassportTexture />
              <View pointerEvents="none" style={s.coverRule} />
              <BookText size={9} color={gold} style={{ letterSpacing: 2, textAlign: 'center' }}>
                KENDİ HİKÂYENİ BİRİKTİR
              </BookText>
              <View style={{ marginTop: '8%', marginBottom: '4%' }}>
                <Spark size={100} />
              </View>
              <BookText
                size={width < 359 ? 24 : Math.max(22, Math.min(28, width * 0.05))}
                color={gold}
                style={{ fontWeight: '600', letterSpacing: 2 }}
              >
                SOSYOSPARK
              </BookText>
              <BookText size={20} color={gold} style={{ marginTop: 10, letterSpacing: 4 }}>
                PASAPORTUM
              </BookText>
              <BookText
                size={17}
                color={gold}
                style={{
                  marginTop: '8%',
                  letterSpacing: 2,
                  lineHeight: 25.5,
                  textAlign: 'center',
                }}
              >
                {'DAHA FAZLA\nİNSAN DAHA GÜZEL\nBİR DÜNYA'}
              </BookText>
              <View style={{ flex: 1 }} />
              <BookText size={9} color={gold} style={{ letterSpacing: 2 }}>
                KEŞFET · BAĞLAN · PAYLAŞ
              </BookText>
            </Pressable>
          </Animated.View>
        </View>
      </View>
      {opened ? (
        <View accessibilityLabel="Pasaport kontrolleri" style={s.controls}>
          {control('← Önceki', () => turn(-1), position === 0)}
          <BookText size={13}>
            Sayfa {position + 1} / {total}
          </BookText>
          {control('Sonraki →', () => turn(1), position + 1 >= total)}
          {control('Pasaportu kapat', close)}
        </View>
      ) : (
        <BookText style={{ textAlign: 'center' }}>Hikâyeni açmak için kapağa dokun.</BookText>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  stage: {
    paddingTop: 48,
    paddingBottom: 52,
    paddingHorizontal: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  binding: { borderRadius: 8 },
  bindingCover: {
    position: 'absolute',
    top: -5,
    bottom: -5,
    left: -5,
    right: -5,
    backgroundColor: '#481721',
    borderRadius: 8,
    boxShadow: '4px 9px 0 #B99970, 8px 18px 24px #38251B45',
  },
  page: {
    minHeight: 600,
    backgroundColor: paper,
    paddingTop: 28,
    paddingBottom: 52,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 10,
    borderBottomLeftRadius: 3,
    overflow: 'hidden',
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46.9 },
  sectionTitle: { lineHeight: 22.8, fontWeight: '600', letterSpacing: 1, marginBottom: 8 },
  badgeSymbol: {
    width: 36,
    height: 36,
    borderWidth: 2,
    borderColor: '#987B47',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 18,
    left: 24,
    right: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: '#A8926F66',
    paddingTop: 10,
  },
  cover: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 21,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#481721',
    overflow: 'hidden',
  },
  coverRule: {
    position: 'absolute',
    top: 13,
    bottom: 13,
    left: 13,
    right: 13,
    borderWidth: 1,
    borderColor: '#BC986B66',
  },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  control: {
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#A38C69',
    borderRadius: 6,
    backgroundColor: paper,
  },
});
