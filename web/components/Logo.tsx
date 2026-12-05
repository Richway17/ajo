export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5b8cff" /><stop offset="1" stopColor="#2a5ef0" /></linearGradient></defs>
      <rect width="32" height="32" rx="9" fill="url(#lg)" />
      <circle cx="16" cy="16" r="8.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeDasharray="10.5 2.85" />
      <circle cx="16" cy="16" r="3.2" fill="#fff" />
    </svg>
  );
}
