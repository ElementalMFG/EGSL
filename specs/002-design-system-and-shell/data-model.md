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

| Field         | Rule                                                         |
| ------------- | ------------------------------------------------------------ |
| `label`       | the name shown                                               |
| `href`        | a path on this site                                          |
| `description` | required on sub-entries, at most 80 characters               |
| `children`    | optional; one level only; the section's own page comes first |

`siteNav` holds only sections whose pages exist: in 002, Contact. A later feature adds its entry in the
same change as its page. `sampleNav` (Equipment, Services with five sub-entries, Projects, Brands, About,
Contact) is used only by the reference page.

An entry is current when the path equals its `href` or sits below it. `/` is current only on the home page.

## EquipmentType (`lib/design/equipment-type.ts`)

`audio`, `lighting`, `staging`, `video`, `effects`, `other`. Each has a label and an accent token;
`other` is neutral. 004 maps categories to types.
