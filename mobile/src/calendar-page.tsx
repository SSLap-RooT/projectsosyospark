import React, { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { eventLocalDay, type CalendarFilter } from '@sosyospark/contracts';
import { Query, Pages, Tabs } from './screen-kit';
import { fetchCalendar } from './reference-api/calendar';
import { Button, Card, Txt, styles, useTheme } from './ui';
import { useApp } from './app-context';
import { NativeEventCard } from './explore';
import { dateLocale } from './locale';

export function NativeCalendarPage() {
  const { navigate } = useApp(),
    c = useTheme();
  const [view, setView] = useState<'month' | 'list'>('month'),
    [filter, setFilter] = useState<CalendarFilter>('upcoming');
  const [month, setMonth] = useState(() => {
    const today = eventLocalDay().split('-').map(Number);
    return new Date(today[0]!, today[1]! - 1, 1);
  });
  const [todayKey, setTodayKey] = useState(() => eventLocalDay());
  useEffect(() => {
    const refresh = () => setTodayKey(eventLocalDay());
    const timer = setInterval(refresh, 30000);
    const subscription = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const [selected, setSelected] = useState<number | null>(null);
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`,
    nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const from = new Date(`${monthKey}-01T00:00:00+03:00`).toISOString(),
    to = new Date(
      `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01T00:00:00+03:00`,
    ).toISOString();
  const header = (
    <>
      <Txt large translateText>
        Takvimim
      </Txt>
      <Tabs
        value={view}
        onChange={setView}
        items={[
          { id: 'month', label: 'Takvim' },
          { id: 'list', label: 'Liste' },
        ]}
      />
    </>
  );
  if (view === 'list')
    return (
      <Pages
        identity={`calendar/${filter}`}
        load={async (cursor) => {
          const data = await fetchCalendar({ filter, limit: 20, ...(cursor ? { cursor } : {}) });
          return { items: data.events, nextCursor: data.nextCursor };
        }}
        header={
          <>
            {header}
            <Tabs
              value={filter}
              onChange={setFilter}
              items={[
                { id: 'all', label: 'Tümü' },
                { id: 'today', label: 'Bugün' },
                { id: 'week', label: 'Bu hafta' },
                { id: 'upcoming', label: 'Yaklaşan' },
                { id: 'past', label: 'Geçmiş' },
              ]}
            />
          </>
        }
        itemKey={(event) => event.publicId}
        empty="Bu tarih aralığında etkinliğin yok."
        render={(event, refresh) => (
          <NativeEventCard event={event} navigate={navigate} refresh={refresh} />
        )}
      />
    );
  const offset = (month.getDay() + 6) % 7,
    days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <Query
      identity={`calendar-month/${from}`}
      load={() => fetchCalendar({ filter: 'all', from, to, limit: 100 })}
    >
      {(data, refresh) => (
        <>
          {header}
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Button
              secondary
              title="Önceki ay"
              onPress={() => {
                setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
                setSelected(null);
              }}
            />
            <Txt>{month.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })}</Txt>
            <Button
              secondary
              title="Sonraki ay"
              onPress={() => {
                setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));
                setSelected(null);
              }}
            />
          </View>
          <Button
            secondary
            title="Bugün"
            onPress={() => {
              const [year, current, day] = eventLocalDay().split('-').map(Number);
              setMonth(new Date(year!, current! - 1, 1));
              setSelected(day!);
            }}
          />
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: 42 }, (_, index) => {
                const day = index - offset + 1,
                  active = day >= 1 && day <= days;
                const today = active && todayKey === `${monthKey}-${String(day).padStart(2, '0')}`;
                const count = active
                  ? data.events.filter((event) => {
                      return (
                        eventLocalDay(new Date(event.startsAt)) ===
                        `${monthKey}-${String(day).padStart(2, '0')}`
                      );
                    }).length
                  : 0;
                return (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={
                      active ? `${today ? 'Bugün · ' : ''}${day} · ${count} etkinlik` : ''
                    }
                    accessibilityState={{ disabled: !active, selected: selected === day }}
                    disabled={!active}
                    onPress={() => setSelected(selected === day ? null : day)}
                    style={{
                      width: '14.28%',
                      minHeight: 48,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 8,
                      borderWidth: selected === day ? 2 : 0,
                      borderColor: c.link,
                      backgroundColor: today ? c.accent : selected === day ? c.border : c.card,
                    }}
                  >
                    <Text
                      style={{
                        color: today ? c.onAccent : c.text,
                        fontWeight: today ? 'bold' : 'normal',
                        fontFamily: 'PlusJakartaSans',
                      }}
                    >
                      {active ? day : ''}
                    </Text>
                    {count ? (
                      <Text style={{ color: today ? c.onAccent : c.link }}>• {count}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </Card>
          {data.events
            .filter(
              (event) =>
                selected === null ||
                eventLocalDay(new Date(event.startsAt)) ===
                  `${monthKey}-${String(selected).padStart(2, '0')}`,
            )
            .map((event) => (
              <NativeEventCard
                key={event.publicId}
                event={event}
                navigate={navigate}
                refresh={refresh}
              />
            ))}
          {!data.events.length ? (
            <Card>
              <Txt muted translateText>
                Bu tarih aralığında etkinliğin yok.
              </Txt>
            </Card>
          ) : null}
          {data.nextCursor ? (
            <Pages
              embedded
              identity={`calendar-month-more/${from}`}
              load={async (cursor) => {
                const result = await fetchCalendar({
                  filter: 'all',
                  from,
                  to,
                  limit: 100,
                  cursor: cursor ?? data.nextCursor!,
                });
                return { items: result.events, nextCursor: result.nextCursor };
              }}
              itemKey={(event) => event.publicId}
              empty=""
              render={(event, reload) =>
                selected === null ||
                eventLocalDay(new Date(event.startsAt)) ===
                  `${monthKey}-${String(selected).padStart(2, '0')}` ? (
                  <NativeEventCard event={event} navigate={navigate} refresh={reload} />
                ) : null
              }
            />
          ) : null}
        </>
      )}
    </Query>
  );
}
