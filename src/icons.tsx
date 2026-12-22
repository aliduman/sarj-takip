import type { ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" />
    </>
  ),
  locate: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
      <circle cx="12" cy="12" r="7.5" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  down: <path d="m6 9 6 6 6-6" />,
  nav: <path d="M3.5 11 20 4l-7 16-2.2-6.8L3.5 11z" />,
  car: (
    <>
      <path d="M5 16v2.5M19 16v2.5" />
      <path d="M3.5 16v-3.2c0-.8.2-1.5.6-2.2l1.8-3.3A2.5 2.5 0 0 1 8.1 6h7.8a2.5 2.5 0 0 1 2.2 1.3l1.8 3.3c.4.7.6 1.4.6 2.2V16a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1z" />
      <path d="M6.5 13h2M15.5 13h2" />
    </>
  ),
  bolt: <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z" />,
  pin: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  more: (
    <>
      <circle cx="12" cy="6" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
};

export function Icon({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <svg className={`i${small ? ' sm' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
