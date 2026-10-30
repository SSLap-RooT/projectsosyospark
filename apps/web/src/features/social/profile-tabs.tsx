'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  IconCalendar,
  IconChevronRight,
  IconGroups,
  IconHash,
  IconImage,
  IconShoppingBag,
  IconStory,
  IconUser,
  IconUsers,
} from '../../components/icons';
import { TabStrip } from '../../components/ui';
import type { Locale } from '../locale';

const icons = {
  posts: IconCalendar,
  about: IconUser,
  friends: IconUsers,
  events: IconCalendar,
  groups: IconGroups,
  stories: IconStory,
  interests: IconHash,
  showcase: IconShoppingBag,
  media: IconImage,
};

/** Reference-style icon tabs; scroll controls expose every existing section. */
export function ProfileTabs({
  items,
  label,
  locale,
}: ComponentProps<typeof TabStrip> & { locale: Locale }) {
  const root = useRef<HTMLDivElement>(null);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);

  function update() {
    const nav = root.current?.querySelector('nav');
    if (!nav) return;
    setCanBack(nav.scrollLeft > 1);
    setCanForward(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1);
  }

  useEffect(() => {
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    if (root.current) observer?.observe(root.current);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [items.length]);

  function scroll(direction: number) {
    const nav = root.current?.querySelector('nav');
    if (!nav) return;
    nav.scrollBy({
      left: direction * Math.max(220, nav.clientWidth * 0.75),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  const back =
    locale === 'tr'
      ? 'Önceki profil sekmeleri'
      : locale === 'de'
        ? 'Vorherige Profilbereiche'
        : 'Previous profile tabs';
  const next =
    locale === 'tr'
      ? 'Sonraki profil sekmeleri'
      : locale === 'de'
        ? 'Weitere Profilbereiche'
        : 'Next profile tabs';
  return (
    <div className="profile-tabbar" ref={root} onScrollCapture={update}>
      <button
        type="button"
        className="profile-tabbar__arrow"
        aria-label={back}
        disabled={!canBack}
        onClick={() => scroll(-1)}
      >
        <IconChevronRight size={22} />
      </button>
      <TabStrip
        label={label}
        items={items.map((item) => {
          const Icon = icons[item.id as keyof typeof icons] ?? IconUser;
          return { ...item, icon: <Icon size={24} /> };
        })}
      />
      <button
        type="button"
        className="profile-tabbar__arrow profile-tabbar__arrow--next"
        aria-label={next}
        disabled={!canForward}
        onClick={() => scroll(1)}
      >
        <IconChevronRight size={22} />
      </button>
    </div>
  );
}
