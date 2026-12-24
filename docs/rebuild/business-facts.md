# Business facts from the live site

Source: https://egsoundandlighting.com/ (Joomla site, © 2020), every page read on 2026-12-24. The owner has
pointed to this site as the source of truth, so the facts below count as **owner facts** under constitution
principle VIII. Anything the site doesn't say is listed under "Not public": it is still an owner question, and the
legacy app's invented copy (inventory §6) must not fill those gaps.

## Identity

- **Name:** E.G. Sound & Lighting (also written "E.G. Sound and Lighting"; the footer typo "E.G, Sound & Lighting" is not the name).
- **Tagline:** "Creating Experiences for People to Experience Creation"
- **Logo:** `docs/brand/logo-legacy-site.png` (1600×180, transparent PNG). Wordmark in a squared techno typeface, royal-blue fill with black outline and white glow. A stacked "E.G. / SOUND & LIGHTING" variant inside a circle appears in event photos (e.g. `jsvisionary/EG_SL_Shot1.jpg`); there is no clean file for it yet.
- **Visual identity in practice:** dark venues, saturated blue beams, domes lit at night. The brand colour is **blue**, not the neon green `#00ff88` the legacy app invented. Design (feature 002/003) should start from the logo's blue.
- **Social:** Facebook https://www.facebook.com/egsoundlighting (also linked as `facebook.com/EG-Sound-Lighting-101412948117714/`), Instagram https://instagram.com/e.g._sound_and_lighting/ (one site link is broken: `www.instagram/…`).

## What the business does (site wording)

Services: "Events Production, Event Management, Sound & Lighting, Stage Design, Stage, Dome and Equipment Rentals
and Art Installations." The home page adds front-of-house, stage and backstage support, unique event design and
production ideas, and indoor and outdoor events, scaling from "local & regional entertainment events".

Event types: entertainment, commercial, corporate, conference and trade show, hospitality, worship, weddings.

**Domes** (a full page, a major line): a wide array of geodesic domes for "event productions, eco shelters,
sustainable development, living studios, disaster relief, trade shows, event venues, musical festival domes,
seminars and VIP accommodations." Both **rentals and purchases**, by inquiry ("so we can find a custom solution").
This matches R-012/R-037/R-043/R-065 (domes are quote-only structures).

**Equipment:** "only a small selection of the equipment and tools we have at our disposal"; also equipment through
"our extensive network of resources and suppliers ... Don't hesitate to ask if we get something for you, for we
almost assuredly can!" The only named item is a **Midas M32** console. The real catalog is `docs/EG 2025
INVENTORY.xlsx` in the legacy repo (feature 001).

**Art installations:** a page of installation photos (e.g. "GEC CrystalMask").

**Merchandise:** "We offer a selection of merchandise if you'd like to display your community commitment and
support for the EG family of products and services." There's a banner but no link, so there's no store URL yet (R-020).

### Mission, Vision, Value (verbatim, for the About page)

- **Mission:** "E.G. Sound & Lighting offers a wide variety of elegant and intelligent installations to meet your needs in Events Production, Event Management, Sound & Lighting, Stage Design, Stage, Dome and Equipment Rentals and Art Installations. Our design and support serve as a medium to take part in a community and movement that not only symbolize progressive themes and aesthetics but combined with a vision that is a lifestyle built around making event production more accessible and collaborative than ever before."
- **Vision:** "We support your event with incredible versatile builds and structures, which we can populate with all the sound and lighting needed, designed and deployed with strict environmental standards, sustainable development and intersectional living in mind."
- **Value:** "We seek to thrive, inspire and transform your event experiences and locations into awe-inspiring works of art. Our projects also take us to where we can meet exciting new people while traveling, building results fast and handling all equipment big and small. With diligent, hard work and the drive to create the best possible experience for our clients and their clients and attendees, we help you build the dream."

Themes to carry into copy: sustainability/eco, community, accessibility and collaboration, art, travel.

## Policies on the site

Only a **privacy notice**: data collected only from what visitors send (email/contact); never sold or rented;
shared only to fulfil the request; marketing email unless the person opts out; people may see, correct or delete
their data; encryption in transit for sensitive data; staff access on a need-to-know basis. Features 003 (legal pages) and 018 (data-request handling) can start
from this and must add what the new app actually does: accounts, Stripe, analytics, cookies.
There are **no rental terms** on the site: deposit, damage, late fees and cancellation are still owner questions.

## Contact form (current)

The only contact channel on the site. Fields: name (with title), company, email*, subject*, message*, address*
(with country), website, "When is the best time to contact you?", "What is the best way to contact you?" The last
two are worth keeping in the new inquiry form (R-065).

## Photography

`docs/rebuild/live-site-media.txt` lists **194 real photos** plus the logo (largest size served: gallery photos at
800×600, slideshow at 2048×1536). `npm run fetch:site-media` downloads them to `assets/legacy-site/` (gitignored).
Excluded: 96 stock images (AdobeStock, dreamstime), which may not be reused.

**Rights to confirm with the owner before shipping:** some dome photos look like partner or supplier portfolio
shots (filenames such as "DomeVizion Images", "303 AshlandDome EV Special", "471 SalesForce EV SpecialEvent",
"298 SimpsonsPremiere EV Special", "312 HotelLanFwaiFong", "320 RockWallWine"). Don't present them as EG's own
projects or name those clients until the owner confirms.

## Not public (still owner questions)

Phone, email, street address, service area (cities/region), hours, years in business, team and owner names,
certifications, pricing, rental policies, testimonials, client names. A web search for public listings
(2026-12-24) found nothing that matches this business.

## Old site URLs (for the 301 map, feature 017)

The live site is Joomla. Its public pages are `/`, `/events.html`, `/equipment.html`, `/domes.html`,
`/art-installations.html`, `/about.html`, `/about-us.html`, `/contact.html`, `/contact-us.html` and
`/our-policies.html`. Before cutover, add any other indexed paths (for example `index.php?…`) from Search Console.
The photos are served from `/images/igallery/…` on the old host, so archive them (feature 018) before DNS changes.
