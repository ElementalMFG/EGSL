'use client'

import { useState, type CSSProperties } from 'react'
import { cn } from 'cn'
import { ImageOffIcon } from 'lucide-react'
import Image, { type ImageProps } from 'next/image'

type Props = Omit<ImageProps, 'src' | 'width' | 'height' | 'fill' | 'onError'> & {
  src: string
  width: number
  height: number
}

/**
 * An image that is replaced by a stand-in of the same shape and name when it cannot be loaded.
 * `className` applies to both, so set the size and the corners there.
 */
export function ImageWithFallback({ src, alt, width, height, className, style, ...props }: Props) {
  // The address that failed, not a flag: another image gets its own try.
  const [failed, setFailed] = useState<string>()

  if (failed === src) {
    return (
      <div
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
        className={cn(
          'from-muted to-card text-brand flex aspect-(--ratio) w-(--width) max-w-full items-center justify-center bg-radial-[at_50%_100%] to-75%',
          className,
        )}
        style={{ '--ratio': `${width} / ${height}`, '--width': `${width}px`, ...style } as CSSProperties}
      >
        <ImageOffIcon aria-hidden="true" className="size-10 max-h-1/2 max-w-1/2" strokeWidth={1.5} />
      </div>
    )
  }

  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={cn('h-auto max-w-full', className)}
      style={style}
      // next/image also reports a failure from before the scripts had started.
      onError={() => setFailed(src)}
    />
  )
}
