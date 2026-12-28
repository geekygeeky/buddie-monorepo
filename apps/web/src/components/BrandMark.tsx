type BrandMarkProps = {
  size?: number
  className?: string
}

/**
 * Buddie logo mark.
 */
export default function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <img
      src="/buddie-logo.png"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block shrink-0 rounded-[22%] object-cover ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  )
}
