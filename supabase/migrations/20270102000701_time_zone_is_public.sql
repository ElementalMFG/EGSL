-- The time zone of the business is no secret, and the times on a customer's account page need it (sign-in and
-- accounts, 006, FR-015). public_settings() gives it out only once the owner has set it. A new database gets the
-- same from the seed.
update public.business_settings set is_public = true where key = 'business.timezone';
