#!/usr/bin/env node
// Downloads the real photos listed in docs/rebuild/live-site-media.txt into assets/legacy-site/
// (gitignored). These are source material for the rebuild; the owner confirms rights before any
// photo ships (see docs/rebuild/business-facts.md).
import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'assets', 'legacy-site')
const list = await readFile(path.join(root, 'docs', 'rebuild', 'live-site-media.txt'), 'utf8')
const urls = list
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l.startsWith('https://egsoundandlighting.com/'))

await mkdir(out, { recursive: true })
let fetched = 0
let skipped = 0
const failed = []
for (const url of urls) {
  const rel = decodeURIComponent(new URL(url).pathname).replace(/^\/images\//, '')
  const file = path.join(out, rel)
  try {
    await access(file)
    skipped++
    continue
  } catch {
    // not downloaded yet
  }
  const res = await fetch(url)
  if (!res.ok) {
    failed.push(`${res.status} ${url}`)
    continue
  }
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, Buffer.from(await res.arrayBuffer()))
  fetched++
}
console.log(`fetch-site-media: ${fetched} downloaded, ${skipped} already present, ${failed.length} failed`)
for (const f of failed) console.log(`  ${f}`)
process.exit(failed.length ? 1 : 0)
