/**
 * The original's logo: the "EG" tile, which turns and grows slightly when it is pointed at, and the
 * business name. Where the row is full the name goes onto two lines; on phones only the tile shows, and
 * the name is there for screen readers. The tile is read out too, because voice control finds the link by
 * the text it shows.
 */
export function Logo({ name }: { name: string }) {
  return (
    <span className="group/logo flex items-center gap-2.5">
      <span className="gradient-neon text-primary-foreground duration-base ease-spring flex size-9 shrink-0 items-center justify-center rounded-lg border border-transparent bg-origin-border text-base font-extrabold transition-[scale,rotate] motion-safe:group-hover/logo:scale-110 motion-safe:group-hover/logo:rotate-5">
        EG
      </span>{' '}
      <span className="group-hover/logo:text-brand duration-fast text-lg leading-tight font-bold text-balance transition-colors max-md:sr-only md:min-w-23 xl:text-base xl:leading-[1.15]">
        {name}
      </span>
    </span>
  )
}
