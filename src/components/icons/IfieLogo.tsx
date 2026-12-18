interface IfieLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function IfieLogo({ size = 28, showWordmark = false, className = '' }: IfieLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="3"
          y="3"
          width="30"
          height="30"
          rx="9"
          stroke="currentColor"
          strokeWidth="2.2"
          className="text-zinc-900 dark:text-zinc-100"
        />
        <path
          d="M12.5 11.5H23.5M18 11.5V24.5M13.5 24.5H22.5"
          stroke="var(--ifie-accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="25.5" cy="11.5" r="2" fill="var(--ifie-accent)" />
      </svg>
      {showWordmark && (
        <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
          IFIE
        </span>
      )}
    </span>
  );
}
