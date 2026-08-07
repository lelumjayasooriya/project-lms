export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill={inverted ? '#ffffff' : '#0a0a0a'} />
        <path d="M9 8h4.6v12.4H23V24H9V8Z" fill={inverted ? '#0a0a0a' : '#ffffff'} />
        <circle cx="22.5" cy="11" r="3.5" fill="#d01128" />
      </svg>
      <span
        className={`text-lg font-extrabold tracking-tight ${inverted ? 'text-white' : 'text-ink'}`}
      >
        Lumen
      </span>
    </span>
  )
}
