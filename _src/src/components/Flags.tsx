export function FlagUK({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 22" role="img" aria-label="English">
      <rect width="32" height="22" rx="3" fill="#012169" />
      <path d="M0 0 32 22M32 0 0 22" stroke="#fff" strokeWidth="4.6" />
      <path d="M0 0 32 22M32 0 0 22" stroke="#C8102E" strokeWidth="2" />
      <path d="M16 0v22M0 11h32" stroke="#fff" strokeWidth="7.4" />
      <path d="M16 0v22M0 11h32" stroke="#C8102E" strokeWidth="4.4" />
      <rect width="32" height="22" rx="3" fill="none" stroke="rgba(0,0,0,.2)" />
    </svg>
  );
}

export function FlagHK({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 22" role="img" aria-label="粵語">
      <rect width="32" height="22" rx="3" fill="#DE2910" />
      <g transform="translate(16 11)">
        {[0, 72, 144, 216, 288].map((deg) => (
          <path
            key={deg}
            d="M0 -1.7C2.1 -2.3 3.3 -4.6 2.5 -6.6C1.3 -6.1 0.2 -5.4 -0.4 -4.1C-0.6 -3.2 -0.4 -2.4 0 -1.7Z"
            transform={`rotate(${deg})`}
            fill="#fff"
          />
        ))}
        <circle r="1.15" fill="#DE2910" />
      </g>
      <rect width="32" height="22" rx="3" fill="none" stroke="rgba(0,0,0,.2)" />
    </svg>
  );
}
