import Image, { type ImageProps } from 'next/image'

/** The logo from docs/brand/. It is 1600 pixels wide: `sizes` and the layout never ask for more. */
export function Wordmark({ alt, sizes, ...props }: Omit<ImageProps, 'src' | 'width' | 'height'>) {
  return <Image src="/brand/eg-wordmark.png" width={1600} height={180} alt={alt} sizes={sizes} {...props} />
}
