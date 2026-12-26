const MAIN_TEXT = "TrailSight";
const ACCENT_TEXT = "by m4dj";

interface ShimmerBrandProps {
  className?: string;
}

export function ShimmerBrand({ className = "" }: ShimmerBrandProps) {
  return (
    <span
      className={`inline-flex items-baseline whitespace-nowrap shrink-0 ${className}`}
      aria-label={`${MAIN_TEXT} ${ACCENT_TEXT}`}
    >
      <span className="font-display font-semibold tracking-tight" aria-hidden="true">
        {MAIN_TEXT.split("").map((char, idx) => (
          <span
            key={`m-${idx}`}
            className="brand-letter-main inline-block"
            style={{ animationDelay: `${(idx * 0.11).toFixed(2)}s` }}
          >
            {char}
          </span>
        ))}
      </span>
      <span className="w-[0.3em]" aria-hidden="true" />
      <span className="font-sans text-xs font-medium" aria-hidden="true">
        {ACCENT_TEXT.split("").map((char, idx) => (
          <span
            key={`a-${idx}`}
            className="brand-letter-accent inline-block"
            style={{
              animationDelay: `${((MAIN_TEXT.length + 1 + idx) * 0.11).toFixed(2)}s`,
            }}
          >
            {char === " " ? "\u00A0" : char}
          </span>
        ))}
      </span>
    </span>
  );
}
