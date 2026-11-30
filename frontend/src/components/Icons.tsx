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
export const MailIcon = (p: P) => (
  <Svg size={40} strokeWidth={1.8} {...p} d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6" />
);
