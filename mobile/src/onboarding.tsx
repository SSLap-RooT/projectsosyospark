import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import {
  districtsResponseSchema,
  provincesResponseSchema,
  sessionResponseSchema,
  memberInterestsResponseSchema,
  updateMemberInterestsRequestSchema,
  type MemberInterest,
  type Province,
  type District,
  type SessionUser,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { errorMessage } from './api-client';
import { SelectField, f } from './forms';
import { useMessages } from './locale';
import { IconCheck } from './icons';
import { Button, Card, Txt, styles, useTheme } from './ui';

export function LocationOnboarding({ onComplete }: { onComplete: (user: SessionUser) => void }) {
  const [provinces, setProvinces] = useState<Province[]>([]),
    [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvince] = useState(''),
    [districtId, setDistrict] = useState('');
  const [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void api(
      '/api/v1/locations/provinces',
      { signal: controller.signal },
      provincesResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) setProvinces(data.provinces);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!provinceId) return;
    const controller = new AbortController();
    void api(
      `/api/v1/locations/provinces/${encodeURIComponent(provinceId)}/districts`,
      { signal: controller.signal },
      districtsResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) setDistricts(data.districts);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [provinceId, retry]);
  const submit = async () => {
    if (pending.current || !provinceId || !districtId) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await api('/api/v1/profile/location', { method: 'POST', body: { provinceId, districtId } });
      onComplete((await api('/api/v1/auth/session', {}, sessionResponseSchema.parse)).user);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Konumunu seç
        </Txt>
        <Txt muted translateText>
          Şehrindeki ve ilçendeki paylaşımları, etkinlikleri ve grupları keşfet.
        </Txt>
        {error ? (
          <>
            <Txt>{error}</Txt>
            <Button secondary title="Yeniden dene" onPress={() => setRetry((v) => v + 1)} />
          </>
        ) : null}
        <SelectField
          label="İl"
          value={provinceId}
          options={provinces}
          disabled={busy}
          onChange={(id) => {
            setProvince(id);
            setDistrict('');
            setDistricts([]);
          }}
        />
        <SelectField
          label="İlçe"
          value={districtId}
          options={districts}
          disabled={busy || !provinceId}
          onChange={setDistrict}
        />
        {districtId ? (
          <Txt large>
            {provinces.find((p) => p.id === provinceId)?.name} ·{' '}
            {districts.find((d) => d.id === districtId)?.name}
          </Txt>
        ) : null}
        <Txt muted>
          Hesap konumu, yerel içerik ve katılabileceğin etkinlikleri belirler. Değişiklik için 30
          gün bekleme ve yönetici onayı gerekir. Keşif tercihin ayrı tutulur.
        </Txt>
        <Button
          title={busy ? 'Kaydediliyor…' : 'Devam et'}
          disabled={busy || !provinceId || !districtId}
          onPress={() => void submit()}
        />
      </Card>
    </ScrollView>
  );
}

export function InterestOnboarding({ onComplete }: { onComplete: (user: SessionUser) => void }) {
  const c = useTheme();
  const labels = useMessages().profile;
  const [interests, setInterests] = useState<MemberInterest[] | null>(null),
    [selected, setSelected] = useState(new Set<string>()),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [retry, setRetry] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void api(
      '/api/v1/survey/interests',
      { signal: controller.signal },
      memberInterestsResponseSchema.parse,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setInterests(data.interests);
          setSelected(
            new Set(
              data.interests.filter((i) => i.selected && !i.mandatory).map((i) => i.publicId),
            ),
          );
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [retry]);
  const groups = new Map<string, { name: string; items: MemberInterest[] }>();
  for (const interest of interests ?? []) {
    const group = groups.get(interest.categoryPublicId) ?? {
      name: interest.categoryName,
      items: [],
    };
    group.items.push(interest);
    groups.set(interest.categoryPublicId, group);
  }
  const categories = [...groups.values()],
    category = categories[step],
    last = step >= categories.length - 1;
  const optionalIds = (interests ?? []).filter((i) => !i.mandatory).map((i) => i.publicId);
  const all = optionalIds.length > 0 && selected.size === optionalIds.length;
  const hasSelection = category?.items.some((i) => selected.has(i.publicId));
  const finish = async (ids: Set<string>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const body = updateMemberInterestsRequestSchema.parse({ interestPublicIds: [...ids] });
      await api('/api/v1/survey/selection', { method: 'POST', body });
      onComplete((await api('/api/v1/auth/session', {}, sessionResponseSchema.parse)).user);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const advance = (skip = false) => {
    const next = new Set(selected);
    if (skip) for (const i of category?.items ?? []) next.delete(i.publicId);
    setSelected(next);
    if (last) void finish(next);
    else setStep((v) => v + 1);
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          İlgi alanlarını seç
        </Txt>
        <Txt muted translateText>
          Paylaşımlar, takip ettiğin ilgi alanlarına göre gösterilir. Her kategoriden istediğini
          seçebilir veya geçebilirsin.
        </Txt>
        <Txt muted>{labels.interestsHint}</Txt>
        {error ? (
          <>
            <Txt>{error}</Txt>
            <Button secondary title="Yeniden dene" onPress={() => setRetry((v) => v + 1)} />
          </>
        ) : null}
        {!interests ? (
          <ActivityIndicator color={c.accent} />
        ) : (
          <>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
                justifyContent: 'space-between',
              }}
            >
              <Txt muted>{category ? `${step + 1} / ${categories.length}` : ''}</Txt>
              <Txt muted>
                {selected.size} {labels.optionalInterests}
              </Txt>
            </View>
            {optionalIds.length > 0 ? (
              <Button
                secondary
                title={all ? labels.allInterestsSelected : labels.selectAllInterests}
                disabled={busy || all}
                onPress={() => setSelected(new Set(optionalIds))}
              />
            ) : null}
            {all ? (
              <Button
                title={labels.finishInterests}
                disabled={busy}
                onPress={() => void finish(selected)}
              />
            ) : null}
            {selected.size > 0 ? (
              <Button
                secondary
                disabled={busy}
                title={labels.clearInterests}
                onPress={() => setSelected(new Set())}
              />
            ) : null}
            <Txt large>{category?.name ?? 'Şu anda seçilebilir bir ilgi alanı bulunmuyor.'}</Txt>
            {category?.items.map((i) => {
              const checked = i.mandatory || selected.has(i.publicId),
                disabled = busy || i.mandatory;
              return (
                <Pressable
                  key={i.publicId}
                  disabled={disabled}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled }}
                  onPress={() =>
                    setSelected((current) => {
                      const next = new Set(current);
                      if (next.has(i.publicId)) next.delete(i.publicId);
                      else next.add(i.publicId);
                      return next;
                    })
                  }
                  style={{
                    minHeight: 48,
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 12,
                    gap: 10,
                    borderWidth: 1,
                    borderColor: c.border,
                    borderRadius: 8,
                  }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderWidth: 1,
                      borderColor: c.border,
                      backgroundColor: checked ? c.accent : c.card,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    {checked ? <IconCheck size={16} color={c.onAccent} /> : null}
                  </View>
                  <Text style={[f.text, { color: c.text, flex: 1 }]}>{i.name}</Text>
                  {i.mandatory ? (
                    <Txt muted translateText>
                      Zorunlu
                    </Txt>
                  ) : null}
                </Pressable>
              );
            })}
            <View style={styles.row}>
              {step > 0 ? (
                <Button
                  secondary
                  title="Geri"
                  disabled={busy}
                  onPress={() => setStep((v) => v - 1)}
                />
              ) : null}
              {category ? (
                <Button
                  secondary
                  disabled={busy}
                  title={hasSelection ? labels.clearInterestCategory : 'Bu kategoriyi geç'}
                  onPress={() => advance(true)}
                />
              ) : null}
              <Button
                disabled={busy}
                title={busy ? 'Kaydediliyor…' : last ? 'Platforma devam et' : 'Devam'}
                onPress={() => advance()}
              />
            </View>
            {!all ? (
              <Button
                secondary
                disabled={busy}
                title={selected.size ? labels.finishInterests : 'Tümünü geç'}
                onPress={() => void finish(selected)}
              />
            ) : null}
          </>
        )}
      </Card>
    </ScrollView>
  );
}
