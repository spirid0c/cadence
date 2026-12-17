interface IOSSpinnerProps {
  size?: number;
  className?: string;
}

const BLADES = Array.from({ length: 8 }, (_, i) => i);

export function IOSSpinner({ size = 18, className = '' }: IOSSpinnerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {BLADES.map((i) => (
        <rect
          key={i}
          x="10.8"
          y="2"
          width="2.4"
          height="5.6"
          rx="1.2"
          fill="currentColor"
          transform={`rotate(${i * 45} 12 12)`}
          className="animate-ios-blade"
          style={{ animationDelay: `${-(7 - i) * 100}ms` }}
        />
      ))}
    </svg>
  );
}
