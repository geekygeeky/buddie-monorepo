type BrandMarkProps = {
  size?: number
  className?: string
}

/**
 * Buddie mark: ember squircle, serif "B", with the spark + dot as a superscript.
 */
export default function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center rounded-[26%] bg-ember text-paper ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="font-serif italic leading-none"
        style={{ fontSize: size * 0.64, marginTop: -size * 0.03 }}
      >
        B
      </span>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="absolute"
        style={{ width: size * 0.34, height: size * 0.34, right: size * 0.05, top: size * 0.05 }}
      >
        <path d="M9.5 3c.55 3 2 4.45 5 5-3 .55-4.45 2-5 5-.55-3-2-4.45-5-5 3-.55 4.45-2 5-5Z" />
        <circle cx="18" cy="18" r="2.6" />
      </svg>
    </span>
  )
}
