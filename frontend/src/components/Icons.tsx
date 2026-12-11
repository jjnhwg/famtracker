// Stroke icons from the design (24×24 viewBox, currentColor), decorative by default.

type P = { size?: number; strokeWidth?: number; className?: string };

function Svg({ size = 20, strokeWidth = 2, className, d }: P & { d: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export const PlusIcon = (p: P) => <Svg {...p} d="M12 5v14M5 12h14" />;
export const CheckIcon = (p: P) => <Svg strokeWidth={2.5} {...p} d="M5 12l5 5L20 7" />;
export const BackIcon = (p: P) => <Svg size={22} {...p} d="M15 6l-6 6 6 6" />;
export const ForwardIcon = (p: P) => <Svg size={22} {...p} d="M9 6l6 6-6 6" />;
export const ChatIcon = (p: P) => <Svg size={18} {...p} d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />;
export const FlameIcon = (p: P) => (
  <Svg size={18} {...p} d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.8.2 1.6 1 2.6 2 2.8C11 8.5 11.3 5.5 12 3z" />
);
export const CircleCheckIcon = (p: P) => <Svg size={18} {...p} d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM8.5 12.5l2.5 2.5 4.5-5" />;
export const UsersIcon = (p: P) => (
  <Svg size={18} {...p} d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7" />
);
export const GearIcon = (p: P) => (
  <Svg
    size={18}
    {...p}
    d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
  />
);
export const SparkIcon = (p: P) => <Svg size={18} {...p} d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />;
export const CrownIcon = (p: P) => <Svg size={28} {...p} d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" />;
export const TrophyIcon = (p: P) => <Svg size={18} {...p} d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />;
export const WalkIcon =(p: P) => (
  <Svg {...p} d="M13 6a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zM10 21l2.2-6.2M14.5 21l-2.3-6.2 1-4.3M9 12.5l1.5-3.6 2.7-.4 2 3 2.8 1" />
);
export const BookIcon = (p: P) => (
  <Svg {...p} d="M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2zM12 6.5v13" />
);
export const DropIcon = (p: P) => <Svg {...p} d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />;
export const MailIcon = (p: P) => (
  <Svg size={40} strokeWidth={1.8} {...p} d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6" />
);
export const SmileIcon = (p: P) => (
  <Svg size={18} {...p} d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
);
