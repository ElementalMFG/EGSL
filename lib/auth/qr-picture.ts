const SQUARE =
  /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" style="fill:(black|white);stroke:none" \/>/g

/**
 * The same QR code in a small part of its size. The service draws each of the thousands of squares by itself, and
 * without scripts the picture travels with the form each time. A picture drawn in another way stays as it is.
 */
export function smallQrCode(picture: string): string {
  const size = /<svg width="(\d+)" height="\1"/.exec(picture)?.[1]
  const squares = Array.from(picture.matchAll(SQUARE), ([, x, y, width, height, colour]) => ({
    x: Number(x),
    y: Number(y),
    width: Number(width),
    height: Number(height),
    isBlack: colour === 'black',
  }))
  const side = squares[0]?.width
  const isKnown =
    size &&
    squares.every(({ width, height }) => width === side && height === side) &&
    // Nothing is drawn that was not read.
    picture.match(/<(?!\/|\?|!|svg\b)/g)?.length === squares.length
  if (!isKnown) return picture

  // Neighbours in a row become one shape.
  const black = squares.filter(({ isBlack }) => isBlack).sort((a, b) => a.y - b.y || a.x - b.x)
  const shapes: { x: number; y: number; width: number }[] = []
  for (const { x, y, width } of black) {
    const last = shapes.at(-1)
    if (last && last.y === y && last.x + last.width === x) last.width += width
    else shapes.push({ x, y, width })
  }
  const path = shapes.map(({ x, y, width }) => `M${x} ${y}h${width}v${side}h-${width}z`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><path fill="white" d="M0 0h${size}v${size}h-${size}z"/><path shape-rendering="crispEdges" d="${path}"/></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
