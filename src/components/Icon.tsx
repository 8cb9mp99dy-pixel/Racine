export type IconName =
  | 'globe'
  | 'sun'
  | 'people'
  | 'compass'
  | 'chart'
  | 'plus'
  | 'search'
  | 'check'
  | 'chevron-left'
  | 'chevron-right'
  | 'mic'
  | 'camera'
  | 'star'
  | 'gift'
  | 'clock'
  | 'cake'
  | 'link'
  | 'pin'
  | 'close'
  | 'flame'
  | 'download'
  | 'upload'
  | 'play'
  | 'pause';

const PATHS: Record<IconName, string> = {
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.4 3.8 5.5 3.8 9s-1.3 6.6-3.8 9c-2.5-2.4-3.8-5.5-3.8-9S9.5 5.4 12 3z',
  sun: 'M12 7.5A4.5 4.5 0 1012 16.5 4.5 4.5 0 0012 7.5zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  people:
    'M8.5 11a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM2.8 19.4c0-2.9 2.6-4.6 5.7-4.6s5.7 1.7 5.7 4.6M16.2 10.8a2.7 2.7 0 100-5.4M17 14.6c2.4.3 4.2 1.8 4.2 4.1',
  compass: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15.6 8.4l-2 5.2-5.2 2 2-5.2 5.2-2z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  check: 'M4 12.5l5 5L20 6.5',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',
  camera:
    'M3 8.5A1.5 1.5 0 014.5 7h2L8 5h8l1.5 2h2A1.5 1.5 0 0121 8.5v9A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5v-9zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5z',
  gift: 'M3 11h18v9H3v-9zM3 7.5h18V11H3V7.5zM12 7.5V20M12 7.5S10.5 3 8 3.5 8 7.5 12 7.5zM12 7.5S13.5 3 16 3.5 16 7.5 12 7.5z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5.3l3.4 2',
  cake: 'M4 20h16v-6H4v6zM4 14c0-1.7 1.3-3 3-3h10c1.7 0 3 1.3 3 3M12 8V5M8.5 8V6M15.5 8V6',
  link: 'M10.5 13.5a4 4 0 005.7 0l2.6-2.6a4 4 0 10-5.7-5.7l-1.3 1.3M13.5 10.5a4 4 0 00-5.7 0l-2.6 2.6a4 4 0 105.7 5.7l1.3-1.3',
  pin: 'M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  close: 'M6 6l12 12M18 6L6 18',
  flame: 'M12 21c3.6 0 6-2.4 6-5.6 0-3.9-3.4-5.9-4.6-10.4-2 1.6-2.9 3.6-2.9 5.4 0 1-.6 1.8-1.4 1.8-.9 0-1.5-.9-1.4-2C6.5 12 6 13.6 6 15.4 6 18.6 8.4 21 12 21z',
  download: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16',
  upload: 'M12 15V3M7.5 7.5L12 3l4.5 4.5M4 20h16',
  play: 'M8 5.5v13l10.5-6.5L8 5.5z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
};

/** Minimal 24px line icons — the app's only iconography, no emoji. */
export function Icon(props: { name: IconName; size?: number; className?: string; strokeWidth?: number }) {
  const size = props.size ?? 20;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={props.strokeWidth ?? 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={props.className}
      aria-hidden="true"
    >
      <path d={PATHS[props.name]} />
    </svg>
  );
}
