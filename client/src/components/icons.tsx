// One icon family: 24px grid, 2.25 stroke, square caps and mitred joins, to match the hard-cut broadcast plates.
import type { ReactNode } from 'react';

function Icon({ children, size = '1em', label }: { children: ReactNode; size?: string; label?: string }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="square"
      strokeLinejoin="miter"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  );
}

type P = { size?: string; label?: string };

export const IconCheck = (p: P) => (
  <Icon {...p}>
    <path d="M4 12.5l5 5L20 6.5" />
  </Icon>
);
export const IconCross = (p: P) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const IconDash = (p: P) => (
  <Icon {...p}>
    <path d="M5 12h14" />
  </Icon>
);
/** Solid triangle: position gained. */
export const IconUp = (p: P) => (
  <Icon {...p}>
    <path d="M12 5l8 13H4z" fill="currentColor" stroke="none" />
  </Icon>
);
/** Solid triangle: position lost. */
export const IconDown = (p: P) => (
  <Icon {...p}>
    <path d="M12 19L4 6h16z" fill="currentColor" stroke="none" />
  </Icon>
);
export const IconPlay = (p: P) => (
  <Icon {...p}>
    <path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor" stroke="none" />
  </Icon>
);
export const IconPause = (p: P) => (
  <Icon {...p}>
    <path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor" stroke="none" />
  </Icon>
);
export const IconArrowRight = (p: P) => (
  <Icon {...p}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </Icon>
);
export const IconArrowLeft = (p: P) => (
  <Icon {...p}>
    <path d="M20 12H5M11 6l-6 6 6 6" />
  </Icon>
);
export const IconExternal = (p: P) => (
  <Icon {...p}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
  </Icon>
);
export const IconCopy = (p: P) => (
  <Icon {...p}>
    <path d="M8 8h12v12H8zM4 16V4h12" />
  </Icon>
);
export const IconPlus = (p: P) => (
  <Icon {...p}>
    <path d="M12 4v16M4 12h16" />
  </Icon>
);
export const IconSound = (p: P) => (
  <Icon {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />
  </Icon>
);
export const IconMuted = (p: P) => (
  <Icon {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6" />
  </Icon>
);
