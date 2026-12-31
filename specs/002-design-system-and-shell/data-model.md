# Data model: Design system and site shell

No database changes. These are the shapes the shell uses.

## PublicSettings (`lib/settings/public-settings.ts`)

Read from 001's `public_settings()`.

| Field       | Setting key        | Rule                                                                           | When missing or malformed |
| ----------- | ------------------ | ------------------------------------------------------------------------------ | ------------------------- |
| `name`      | `business.name`    | text, 1 to 100 characters                                                      | the confirmed name        |
| `tagline`   | `business.tagline` | text, 1 to 200 characters                                                      | the confirmed tagline     |
| `phone`     | `contact.phone`    | text with 7 to 15 digits; other characters only space, `+`, `-`, `.`, `(`, `)` | `null`                    |
| `email`     | `contact.email`    | email address                                                                  | `null`                    |
| `facebook`  | `social.facebook`  | `https` address on `facebook.com`                                              | `null`                    |
| `instagram` | `social.instagram` | `https` address on `instagram.com`                                             | `null`                    |

`readPublicSettings()` returns one of:

- `{ ok: true, settings }`: a `null` phone or email shows as `TODO(owner)`; a `null` profile is left out.
- `{ ok: false }`: the read failed. The confirmed name and tagline show; phone, email and profiles are left out; the contact button stays.

The phone link is `tel:` followed by the digits, with a leading `+` only when the owner gave one.

## NavEntry (`lib/navigation/site-nav.ts`)

| Field         | Rule                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `label`       | the name shown                                                                                  |
| `href`        | a path on this site                                                                             |
| `description` | required on sub-entries, at most 80 characters                                                  |
| `children`    | optional; one level only; the section's own page comes first and is drawn as the gradient panel |
| `tone`        | optional; `neon`, `audio` or `lighting`: the gradient of the panel; `neon` when missing         |

`siteNav` holds only sections whose pages exist: in 002, Contact. A later feature adds its entry in the
same change as its page. `sampleNav` is used only by the reference pages: Audio Equipment
(audio; PA Systems, Microphones, Mixers, Speakers), Lighting Systems (lighting; LED Fixtures, Moving Heads, Control
Systems, Special Effects), Stage & DJ (neon; Staging, Rigging, Curtains & Drapes), Services with five sub-entries, About
(Projects, Brands) and Contact. Its descriptions begin with "Sample:".

An entry is current when the path equals its `href` or that of a sub-entry, or sits below one of them. `/` is current only on the home page.

## EquipmentType (`lib/design/equipment-type.ts`)

| Field    | Rule                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| `type`   | `audio`, `video`, `lighting`, `rigging`, `staging`, `effects` or `other`                                             |
| `label`  | the name in words, always shown                                                                                      |
| `accent` | a whole text colour class; quiet text for `other`                                                                    |
| `tone`   | `audio` for audio and video, `lighting` for lighting and rigging, `neon` for staging and effects, `null` for `other` |

004 maps categories to types.

## Tone (`lib/design/tones.ts`)

`neon`, `audio`, `lighting`. Whole class names for each: fill, text and `--edge` colour.

## HomeContent (`lib/content/home.ts`)

| Field      | Rule                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `facts`    | four short services named in `business-facts.md`                                                        |
| `stats`    | four of `{ label, value }`; `value` is `null` until the owner confirms it, and then shows `TODO(owner)` |
| `tiles`    | Audio, Lighting, Staging, Video, Effects, Rigging: type and optional `href`                             |
| `services` | Equipment Rentals, Art Installations, Event Production: title, confirmed text or none, optional `href`  |

A tile or service without `href` is not a link. 003 and 004 add the addresses with their pages.
