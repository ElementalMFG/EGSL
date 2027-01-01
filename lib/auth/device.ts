// The order matters: most browsers also name Chrome and Safari, and phones also name a computer.
const BROWSERS: [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\b(?:OPR|OPT|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//, 'Chrome'],
  [/\bVersion\/.*\bSafari\//, 'Safari'],
]
const SYSTEMS: [RegExp, string][] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bWindows\b/, 'Windows'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMacintosh\b/, 'Mac'],
  [/\bLinux\b/, 'Linux'],
]

const find = (names: [RegExp, string][], text: string) => names.find(([pattern]) => pattern.test(text))?.[1]

/**
 * Browser and system in words, for an email and the Team page. Always our own words: a stranger
 * chooses the text of this header, so nothing of it may appear. An iPad may call itself a Mac.
 */
export function describeDevice(userAgent: string | null): string {
  // Real ones are shorter; some patterns take very long on a long text made for that.
  const text = (userAgent ?? '').slice(0, 512)
  const browser = find(BROWSERS, text)
  const system = find(SYSTEMS, text)
  if (system) return `${browser ?? 'Unknown browser'} on ${system}`
  return browser ? `${browser} on an unknown system` : 'Unknown browser'
}
