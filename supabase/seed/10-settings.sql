-- Business settings. Values marked 'set' are copied verbatim from docs/rebuild/business-facts.md
-- (owner facts). 'todo_owner' rows are questions still open with the owner.
-- Re-run: existing keys are skipped, so a value an admin has edited is never overwritten. A changed
-- value in this file therefore does not reach a database that already has the key.

insert into public.business_settings (key, value, status, is_public, description)
values
  ('business.name', to_jsonb('E.G. Sound & Lighting'::text), 'set', true,
   'Business name'),
  ('business.tagline', to_jsonb('Creating Experiences for People to Experience Creation'::text),
   'set', true, 'Tagline'),
  ('business.mission', to_jsonb('E.G. Sound & Lighting offers a wide variety of elegant and intelligent installations to meet your needs in Events Production, Event Management, Sound & Lighting, Stage Design, Stage, Dome and Equipment Rentals and Art Installations. Our design and support serve as a medium to take part in a community and movement that not only symbolize progressive themes and aesthetics but combined with a vision that is a lifestyle built around making event production more accessible and collaborative than ever before.'::text),
   'set', true, 'Mission statement for the About page'),
  ('business.vision', to_jsonb('We support your event with incredible versatile builds and structures, which we can populate with all the sound and lighting needed, designed and deployed with strict environmental standards, sustainable development and intersectional living in mind.'::text),
   'set', true, 'Vision statement for the About page'),
  ('business.value', to_jsonb('We seek to thrive, inspire and transform your event experiences and locations into awe-inspiring works of art. Our projects also take us to where we can meet exciting new people while traveling, building results fast and handling all equipment big and small. With diligent, hard work and the drive to create the best possible experience for our clients and their clients and attendees, we help you build the dream.'::text),
   'set', true, 'Value statement for the About page'),
  ('social.facebook', to_jsonb('https://www.facebook.com/egsoundlighting'::text), 'set', true,
   'Facebook page'),
  ('social.instagram', to_jsonb('https://instagram.com/e.g._sound_and_lighting/'::text), 'set',
   true, 'Instagram profile'),
  ('contact.phone', to_jsonb('TODO(owner)'::text), 'todo_owner', false, 'Public phone number'),
  ('contact.email', to_jsonb('TODO(owner)'::text), 'todo_owner', false, 'Public email address'),
  ('contact.address', to_jsonb('TODO(owner)'::text), 'todo_owner', false, 'Street address'),
  ('business.service_area', to_jsonb('TODO(owner)'::text), 'todo_owner', false,
   'Cities or region served'),
  ('business.timezone', to_jsonb('TODO(owner)'::text), 'todo_owner', false,
   'Time zone for rental periods'),
  ('hours.weekly', to_jsonb('TODO(owner)'::text), 'todo_owner', false, 'Weekly opening hours'),
  ('alerts.recipients', to_jsonb('TODO(owner)'::text), 'todo_owner', false,
   'Who receives admin notifications'),
  ('business.years_in_business', to_jsonb('TODO(owner)'::text), 'todo_owner', false,
   'Years in business')
on conflict (key) do nothing;
