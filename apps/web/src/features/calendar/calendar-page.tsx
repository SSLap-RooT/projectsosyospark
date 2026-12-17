'use client';
import { useContinuation } from '../use-continuation';

import { eventLocalDay, type CalendarFilter, type Event } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EventCard } from '../../components/entity-cards';
import { IconCalendar } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  RetryButton,
  CardSkeleton,
} from '../../components/ui';
import { authPath } from '../auth/routes';
import { EventSectionNav, eventCategoryDisplay } from '../events/events-pages';
import { BookmarkButton } from '../saved/bookmark-button';
import type { Locale, Messages } from '../locale';
import { fetchCalendar } from './calendar-api';

const filters = ['today', 'week', 'upcoming', 'past'] as const;

function isoDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const weekday = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - weekday);
  return Array.from({ length: 42 }, (_, index) => {
    const next = new Date(start);
    next.setDate(start.getDate() + index);
    return next;
  });
}

export function CalendarPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.calendar;
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const [filter, setFilter] = useState<CalendarFilter>('upcoming');
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => {
    const today = eventLocalDay().split('-');
    return { year: Number(today[0]), month: Number(today[1]) - 1 };
  });
  const [todayKey, setTodayKey] = useState(() => eventLocalDay());
  useEffect(() => {
    const refresh = () => setTodayKey(eventLocalDay());
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const from = new Date(Date.UTC(cursor.year, cursor.month, 1, -3)).toISOString();
  const to = new Date(Date.UTC(cursor.year, cursor.month + 1, 1, -3)).toISOString();

  const paging = useContinuation(locale);
  async function load(nextPage?: string) {
    const request = paging.start(nextPage);
    setError(null);
    if (!nextPage) setEvents(null);
    try {
      const query =
        view === 'calendar'
          ? { filter: 'all' as const, from, to, limit: 100 }
          : { filter, limit: 30 };
      const result = await fetchCalendar({ ...query, ...(nextPage ? { cursor: nextPage } : {}) });
      if (!request.active()) return;
      request.done(result.nextCursor);
      setEvents((old) =>
        nextPage
          ? [...new Map([...(old ?? []), ...result.events].map((v) => [v.publicId, v])).values()]
          : result.events,
      );
    } catch {
      if (!request.active()) return;
      request.fail();
      if (nextPage) return;
      setEvents([]);
      setError(t.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, filter, from, to]);

  const byDay = new Map<string, Event[]>();
  for (const event of events ?? []) {
    const key = eventLocalDay(new Date(event.startsAt));
    const list = byDay.get(key) ?? [];
    list.push(event);
    byDay.set(key, list);
  }
  const monthDays = monthCells(cursor.year, cursor.month);
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    locale === 'en' ? 'en-GB' : locale === 'de' ? 'de-DE' : 'tr-TR',
    { month: 'long', year: 'numeric' },
  );
  const selectedEvents = selectedDay ? (byDay.get(selectedDay) ?? []) : (events ?? []);
  const listEvents = view === 'calendar' ? selectedEvents : (events ?? []);

  return (
    <PageContainer>
      <PageHeader title={t.title} lead={t.lead} />
      <EventSectionNav locale={locale} active="calendar" />

      <div className="ss-toolbar">
        <nav className="ss-chips" aria-label={t.title}>
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              className={`ss-chip${filter === item && view === 'list' ? ' is-active' : ''}`}
              aria-pressed={filter === item && view === 'list'}
              onClick={() => {
                setFilter(item);
                setView('list');
              }}
            >
              {t[item]}
            </button>
          ))}
        </nav>
        <div className="ss-chips" role="group" aria-label={t.viewCalendar}>
          <button
            type="button"
            className={`ss-chip${view === 'calendar' ? ' is-active' : ''}`}
            aria-pressed={view === 'calendar'}
            onClick={() => setView('calendar')}
          >
            {t.viewCalendar}
          </button>
          <button
            type="button"
            className={`ss-chip${view === 'list' ? ' is-active' : ''}`}
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            {t.viewList}
          </button>
        </div>
      </div>

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : events === null ? (
        <CardSkeleton />
      ) : view === 'calendar' ? (
        <div className="event-cal">
          <div className="event-cal__nav">
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => (
                setSelectedDay(null),
                setCursor((current) =>
                  current.month === 0
                    ? { year: current.year - 1, month: 11 }
                    : { year: current.year, month: current.month - 1 },
                )
              )}
            >
              ←
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => (
                setSelectedDay(null),
                setCursor((current) =>
                  current.month === 11
                    ? { year: current.year + 1, month: 0 }
                    : { year: current.year, month: current.month + 1 },
                )
              )}
            >
              →
            </button>
          </div>
          <div className="event-cal__grid">
            {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((label, index) => (
              <span key={label} className="event-cal__dow">
                {locale === 'en'
                  ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][index]
                  : locale === 'de'
                    ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][index]
                    : label}
              </span>
            ))}
            {monthDays.map((day) => {
              const key = isoDay(day);
              const inMonth = day.getMonth() === cursor.month;
              const items = byDay.get(key) ?? [];
              const count = items.length;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={todayKey === key ? 'date' : undefined}
                  aria-pressed={selectedDay === key}
                  title={todayKey === key ? t.today : undefined}
                  className={`event-cal__day${inMonth ? '' : ' is-muted'}${selectedDay === key ? ' is-active' : ''}${count ? ' has-events' : ''}`}
                  onClick={() => setSelectedDay(selectedDay === key ? null : key)}
                >
                  <span className="event-cal__num">{day.getDate()}</span>
                  {count ? (
                    <span className="event-cal__count" aria-hidden="true">
                      {count}
                    </span>
                  ) : null}
                  {count ? (
                    <span className="event-cal__pills">
                      {items.slice(0, 2).map((item) => (
                        <span key={item.publicId} className="event-cal__pill">
                          <strong>{item.title}</strong>
                        </span>
                      ))}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="event-cal__strip" aria-label={t.viewCalendar}>
            {monthDays
              .filter((day) => day.getMonth() === cursor.month)
              .map((day) => {
                const key = isoDay(day);
                const count = byDay.get(key)?.length ?? 0;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`event-cal__strip-day${selectedDay === key ? ' is-active' : ''}${count ? ' has-events' : ''}`}
                    onClick={() => setSelectedDay(selectedDay === key ? null : key)}
                  >
                    <span>{day.getDate()}</span>
                    {count ? <b className="event-cal__count">{count}</b> : null}
                  </button>
                );
              })}
          </div>
          <div className="event-cal__agenda">
            {listEvents.length === 0 ? (
              <EmptyBlock icon={<IconCalendar size={24} />} title={t.empty} description={t.lead} />
            ) : (
              <EventGrid events={listEvents} locale={locale} messages={messages} />
            )}
          </div>
        </div>
      ) : events.length === 0 ? (
        <EmptyBlock
          icon={<IconCalendar size={24} />}
          title={t.empty}
          description={t.lead}
          actions={
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'events')}
            >
              {messages.desktopNav.events}
            </Link>
          }
        />
      ) : (
        <EventGrid events={events} locale={locale} messages={messages} />
      )}
      {paging.more(load)}
    </PageContainer>
  );
}

function EventGrid({
  events,
  locale,
  messages,
}: {
  events: Event[];
  locale: Locale;
  messages: Messages;
}) {
  return (
    <div className="ss-cards">
      {events.map((event) => (
        <EventCard
          key={event.publicId}
          event={event}
          locale={locale}
          messages={messages}
          labels={{
            category: eventCategoryDisplay(locale, event.category.slug, event.category.nameKey),
            detail: messages.groups.detail,
            remaining: messages.groups.members,
          }}
          extra={
            <BookmarkButton
              entityType="event"
              publicId={event.publicId}
              messages={messages}
              compact
            />
          }
        />
      ))}
    </div>
  );
}
