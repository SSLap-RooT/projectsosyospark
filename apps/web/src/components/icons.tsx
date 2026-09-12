import type { SVGProps } from 'react';

export type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/**
 * One stroke-based icon family for the whole product: 24px grid, 1.7 stroke,
 * round caps. `currentColor` everywhere so tone comes from the surrounding UI.
 */
function svgProps({ size, ...props }: IconProps) {
  const dimension = size ?? 20;
  return {
    width: dimension,
    height: dimension,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    focusable: 'false' as const,
    ...props,
  };
}

export function IconHome(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.5 10.6 12 3.8l8.5 6.8V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.6H9.2v5.6H5A1.5 1.5 0 0 1 3.5 19v-8.4Z" />
    </svg>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="9.2" cy="8.4" r="3.2" />
      <path d="M3.4 19.4a5.8 5.8 0 0 1 11.6 0" />
      <path d="M16.6 6.2a3 3 0 0 1 0 5.9" />
      <path d="M17.6 14.2a4.6 4.6 0 0 1 3.4 4.4" />
    </svg>
  );
}

export function IconUser(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="8.6" r="3.6" />
      <path d="M5.4 20a6.6 6.6 0 0 1 13.2 0" />
    </svg>
  );
}

export function IconUserPlus(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="10" cy="8.4" r="3.4" />
      <path d="M3.8 19.6a6.2 6.2 0 0 1 12.4 0" />
      <path d="M18.6 8v5M16.1 10.5h5" />
    </svg>
  );
}

export function IconUserCheck(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="10" cy="8.4" r="3.4" />
      <path d="M3.8 19.6a6.2 6.2 0 0 1 12.4 0" />
      <path d="m16.4 10.4 1.9 1.9 3.3-3.5" />
    </svg>
  );
}

export function IconUserMinus(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="10" cy="8.4" r="3.4" />
      <path d="M3.8 19.6a6.2 6.2 0 0 1 12.4 0" />
      <path d="M16.1 10.5h5" />
    </svg>
  );
}

export function IconGroups(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="8" cy="9" r="2.6" />
      <circle cx="16" cy="9" r="2.6" />
      <path d="M3.2 19a4.8 4.8 0 0 1 9.6 0" />
      <path d="M13.6 14.6A4.8 4.8 0 0 1 20.8 19" />
    </svg>
  );
}

export function IconCalendar(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.4" />
      <path d="M8.2 3v4M15.8 3v4M3.6 10h16.8" />
    </svg>
  );
}

export function IconBuilding(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4.2 20.4V6.6l7.8-3.2 7.8 3.2v13.8" />
      <path d="M9.4 20.4v-5.2h5.2v5.2" />
      <path d="M8.6 9.2h1.6M13.8 9.2h1.6M8.6 12.2h1.6M13.8 12.2h1.6" />
    </svg>
  );
}

export function IconGavel(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="m5 19h8" />
      <path d="m9 15.6 5.4-5.4" />
      <path d="m13 5.6 5.4 5.4-2.1 2.1L10.9 7.7 13 5.6Z" />
      <path d="m8.4 11.6 3.6 3.6-1.6 1.6-3.6-3.6 1.6-1.6Z" />
    </svg>
  );
}

export function IconWallet(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.2" y="6" width="17.6" height="13" rx="2.6" />
      <path d="M3.2 10.4h17.6" />
      <circle cx="16.6" cy="14.6" r="1.1" />
    </svg>
  );
}

export function IconSparkle(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 3.4l1.9 4.9 4.9 1.9-4.9 1.9-1.9 4.9-1.9-4.9-4.9-1.9 4.9-1.9L12 3.4Z" />
      <path d="M18.4 16.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
    </svg>
  );
}

export function IconBell(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6.2 10.4a5.8 5.8 0 0 1 11.6 0c0 3.6 1.4 5.2 1.4 5.2H4.8s1.4-1.6 1.4-5.2Z" />
      <path d="M10 18.8a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="2.9" />
      <path d="M12 3.4v2.2M12 18.4v2.2M4.9 7.8l1.9 1.1M17.2 15.1l1.9 1.1M4.9 16.2l1.9-1.1M17.2 8.9l1.9-1.1" />
    </svg>
  );
}

export function IconShield(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 3.4 19 6v5.6c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6l7-2.6Z" />
      <path d="m9.2 12.2 2 2 3.6-3.9" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4.2 4.2" />
    </svg>
  );
}

export function IconMapPin(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 20.8s-6.4-5.5-6.4-10.2a6.4 6.4 0 1 1 12.8 0c0 4.7-6.4 10.2-6.4 10.2Z" />
      <circle cx="12" cy="10.4" r="2.4" />
    </svg>
  );
}

export function IconCompass(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="m9.4 14.6 1.4-4.2 4.2-1.4-1.4 4.2-4.2 1.4Z" />
    </svg>
  );
}

export function IconPlusCircle(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 8.4v7.2M8.4 12h7.2" />
    </svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 5.2v13.6M5.2 12h13.6" />
    </svg>
  );
}

export function IconHash(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M5 9.2h14M5 14.8h14M9.6 4.4 8 19.6M16 4.4 14.4 19.6" />
    </svg>
  );
}

export function IconSmile(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M8.6 10.1h.01M15.4 10.1h.01M8.4 14.2c.9 1.4 2.2 2.1 3.6 2.1s2.7-.7 3.6-2.1" />
    </svg>
  );
}

export function IconHeart(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 20s-7.4-4.4-7.4-9.4A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.4 2.4C19.4 15.6 12 20 12 20Z" />
    </svg>
  );
}

export function IconComment(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M20.4 11.6c0 4.1-3.8 7.4-8.4 7.4a9.6 9.6 0 0 1-2.6-.35L5.2 20.2l1.1-3.2a7 7 0 0 1-2.7-5.4C3.6 7.5 7.4 4.2 12 4.2s8.4 3.3 8.4 7.4Z" />
    </svg>
  );
}

export function IconRepost(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6.6 8.6h9.2a3 3 0 0 1 3 3v1" />
      <path d="m9.2 5.8-2.8 2.8 2.8 2.8" />
      <path d="M17.4 15.4H8.2a3 3 0 0 1-3-3v-1" />
      <path d="m14.8 18.2 2.8-2.8-2.8-2.8" />
    </svg>
  );
}

export function IconMore(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="6" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconImage(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.4" y="5" width="17.2" height="14" rx="2.4" />
      <circle cx="8.8" cy="10" r="1.5" />
      <path d="m4.4 17.6 4.6-4.4 3.4 3 2.6-2.2 4.6 4" />
    </svg>
  );
}

export function IconVideo(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.4" y="5.2" width="12.8" height="13.6" rx="2.2" />
      <path d="m16.2 10 4.4-2.4v8.8L16.2 14v-4Z" />
    </svg>
  );
}

export function IconPoll(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M5 19.4V13M12 19.4V5M19 19.4v-9" />
    </svg>
  );
}

export function IconSend(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M20.2 4.2 3.8 10.4l6 2.2 2.2 6 8.2-14.4Z" />
      <path d="m9.8 12.6 4.6-4.6" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="m6.4 6.4 11.2 11.2M17.6 6.4 6.4 17.6" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="m5 12.6 4.6 4.6L19 7.4" />
    </svg>
  );
}

export function IconCheckCircle(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="m8.4 12.2 2.4 2.4 4.8-5" />
    </svg>
  );
}

export function IconVerified(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M12 2.9l2.2 1.7 2.7-.3 1 2.6 2.3 1.5-.8 2.6.8 2.6-2.3 1.5-1 2.6-2.7-.3L12 21.1l-2.2-1.7-2.7.3-1-2.6L3.8 15.6l.8-2.6-.8-2.6 2.3-1.5 1-2.6 2.7.3L12 2.9Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="m8.9 12.2 2.1 2.1 4.1-4.4" stroke="#fff" strokeWidth="1.9" />
    </svg>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 8v4.6M12 16.1v.1" />
    </svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 11v5M12 7.9v.1" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="5" y="10.4" width="14" height="9.6" rx="2.4" />
      <path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4" />
    </svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M14.4 5.4H7.8a2 2 0 0 0-2 2v9.2a2 2 0 0 0 2 2h6.6" />
      <path d="M17 8.6 20.4 12 17 15.4M10.6 12h9.8" />
    </svg>
  );
}

export function IconClock(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.6V12l3 1.9" />
    </svg>
  );
}

export function IconTicket(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4 9.4V7.4a1.6 1.6 0 0 1 1.6-1.6h12.8A1.6 1.6 0 0 1 20 7.4v2a2.6 2.6 0 0 0 0 5.2v2a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 16.6v-2a2.6 2.6 0 0 0 0-5.2Z" />
      <path d="M12 8.4v7.2" strokeDasharray="1.6 1.8" />
    </svg>
  );
}

export function IconQr(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="4" y="4" width="6" height="6" rx="1.4" />
      <rect x="14" y="4" width="6" height="6" rx="1.4" />
      <rect x="4" y="14" width="6" height="6" rx="1.4" />
      <path d="M14 14h2.6v2.6H14zM17.4 17.4H20V20h-2.6z" />
    </svg>
  );
}

export function IconDocument(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M13.4 3.6H7.4a2 2 0 0 0-2 2v12.8a2 2 0 0 0 2 2h9.2a2 2 0 0 0 2-2V8.8l-5.2-5.2Z" />
      <path d="M13.2 3.8v4.6h5.2M8.8 13.4h6.4M8.8 16.4h4.2" />
    </svg>
  );
}

export function IconChart(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4 19.4h16.4" />
      <path d="M6.8 19.4V9.8M11.6 19.4V5.6M16.4 19.4v-6.6" />
    </svg>
  );
}

export function IconMegaphone(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4.6 10.6v3.2a1.6 1.6 0 0 0 1.6 1.6h1.4l1 4.2h2.2l-1-4.2h1.4l7.2 3.2V6.8L11.2 10H6.2a1.6 1.6 0 0 0-1.6.6Z" />
    </svg>
  );
}

export function IconFlag(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6 20.4V4.6M6 5.4h11l-1.9 4 1.9 4H6" />
    </svg>
  );
}

export function IconBan(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="m6.6 6.6 10.8 10.8" />
    </svg>
  );
}

export function IconScale(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 4.4v15.2M7 19.6h10" />
      <path d="M5 8.6h14M5 8.6 2.8 13.6a2.6 2.6 0 0 0 4.4 0L5 8.6ZM19 8.6l-2.2 5a2.6 2.6 0 0 0 4.4 0L19 8.6Z" />
    </svg>
  );
}

export function IconList(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M8.6 7h11.8M8.6 12h11.8M8.6 17h11.8M4.4 7v.1M4.4 12v.1M4.4 17v.1" />
    </svg>
  );
}

export function IconArrowUp(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 19.4V5M6.4 10.6 12 5l5.6 5.6" />
    </svg>
  );
}

export function IconArrowDown(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 4.6V19M6.4 13.4 12 19l5.6-5.6" />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M19 12H5M10.6 6.4 5 12l5.6 5.6" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="m9.4 6 6 6-6 6" />
    </svg>
  );
}

export function IconBank(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.6 9.6 12 4.6l8.4 5" />
      <path d="M5.6 9.6v8.8M18.4 9.6v8.8M9.6 12.4v6M14.4 12.4v6M3.4 20.4h17.2" />
    </svg>
  );
}

export function IconCard(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.2" y="5.6" width="17.6" height="12.8" rx="2.4" />
      <path d="M3.2 10h17.6M6.6 14.4h3.2" />
    </svg>
  );
}

export function IconGlobe(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.6 12h16.8M12 3.6c2.2 2.4 3.3 5.2 3.3 8.4S14.2 18 12 20.4c-2.2-2.4-3.3-5.2-3.3-8.4S9.8 6 12 3.6Z" />
    </svg>
  );
}

export function IconStory(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="8.4" strokeDasharray="3.2 2.4" />
      <circle cx="12" cy="12" r="3.4" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M2.8 12S6.4 6.2 12 6.2 21.2 12 21.2 12 17.6 17.8 12 17.8 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4.4 8.4C3.3 9.7 2.8 12 2.8 12s3.6 5.8 9.2 5.8c1.4 0 2.6-.3 3.7-.8" />
      <path d="M9.6 6.6a8.4 8.4 0 0 1 2.4-.4c5.6 0 9.2 5.8 9.2 5.8s-.9 1.5-2.5 3" />
      <path d="m4 4 16 16" />
    </svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M5 7.4h14M9.4 7.4V5.6a1.4 1.4 0 0 1 1.4-1.4h2.4a1.4 1.4 0 0 1 1.4 1.4v1.8" />
      <path d="M6.6 7.4l.8 11a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.8-11" />
    </svg>
  );
}

export function IconEdit(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M4.6 19.4h4l10-10a2.1 2.1 0 0 0-3-3l-10 10v3Z" />
      <path d="m14.4 6.4 3.2 3.2" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20.4 4.6v4.2h-4.2" />
    </svg>
  );
}

export function IconInbox(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.6 13.4 6.4 5.6h11.2l2.8 7.8v4.6a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6v-4.6Z" />
      <path d="M3.6 13.4h4.6a3.8 3.8 0 0 0 7.6 0h4.6" />
    </svg>
  );
}

export function IconSun(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 3.4v1.8M12 18.8v1.8M4.6 12H2.8M21.2 12h-1.8M6.2 6.2l1.3 1.3M16.5 16.5l1.3 1.3M6.2 17.8l1.3-1.3M16.5 7.5l1.3-1.3" />
    </svg>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M16.8 13.6A6.4 6.4 0 0 1 10.2 5a6.6 6.6 0 1 0 6.6 8.6Z" />
    </svg>
  );
}

export function IconTag(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.8 12.4 11.6 4.6h6.8v6.8l-7.8 7.8a1.6 1.6 0 0 1-2.3 0L3.8 14.7a1.6 1.6 0 0 1 0-2.3Z" />
      <circle cx="15.4" cy="8.6" r="1.1" />
    </svg>
  );
}

export function IconBookmark(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M7 4.5h10a1.2 1.2 0 0 1 1.2 1.2v14.2L12 16.4 5.8 19.9V5.7A1.2 1.2 0 0 1 7 4.5Z" />
    </svg>
  );
}

export function IconWifi(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M5 9.2a10 10 0 0 1 14 0" />
      <path d="M7.6 12a6.4 6.4 0 0 1 8.8 0" />
      <path d="M10.2 14.7a2.8 2.8 0 0 1 3.6 0" />
      <circle cx="12" cy="17.6" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconMusic(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="7.4" cy="16.6" r="2.4" />
      <circle cx="16.6" cy="14.6" r="2.4" />
      <path d="M9.8 16.6V6.4l9.2-1.8v10" />
    </svg>
  );
}

export function IconSnowflake(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 4.4v15.2M6.4 7.2 17.6 16.8M17.6 7.2 6.4 16.8" />
      <path d="M9.4 5.6 12 8.2l2.6-2.6M5.6 9.4 8.2 12l-2.6 2.6M18.4 9.4 15.8 12l2.6 2.6M9.4 18.4 12 15.8l2.6 2.6" />
    </svg>
  );
}

export function IconWine(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M8 4.6h8l-.8 6.2a3.2 3.2 0 0 1-6.4 0L8 4.6Z" />
      <path d="M12 13.8v5.6M8.8 19.4h6.4" />
    </svg>
  );
}

export function IconSmoke(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.6 16.6h12.2a2.2 2.2 0 0 0 0-4.4H8.4" />
      <path d="M17.4 9.6c.8-.8.8-2.2 0-3M19.6 8.4c1.2-1.2 1.2-3.2 0-4.4" />
    </svg>
  );
}

export function IconChild(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="7.2" r="2.6" />
      <path d="M7.4 19.4v-2.2a4.6 4.6 0 0 1 9.2 0v2.2" />
      <path d="M9.2 13.4h5.6" />
    </svg>
  );
}

export function IconWaiter(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <circle cx="12" cy="7" r="2.4" />
      <path d="M8 19.4v-4.2a4 4 0 0 1 8 0v4.2" />
      <path d="M4.8 12.4h4.2M15 12.4h4.2" />
    </svg>
  );
}

export function IconPhone(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M5 4h3.2l1.4 3.5-2 1.6a13.4 13.4 0 0 0 5.3 5.3l1.6-2L18 13.8V17a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z" />
    </svg>
  );
}

export function IconMail(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <rect x="3.2" y="4.8" width="17.6" height="14.4" rx="2" />
      <path d="m4 6.4 8 6 8-6" />
    </svg>
  );
}

export function IconExternalLink(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M14 5h5v5M10 14 18.6 5.4M19 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 18V7.5A1.5 1.5 0 0 1 6.5 6H11" />
    </svg>
  );
}

export function IconShoppingBag(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}
