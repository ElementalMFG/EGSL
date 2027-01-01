-- Sign-in and accounts (006): for the emails that one visitor asked for, which needsRobotCheck() in lib/auth/robots.ts
-- looks up each time a form is shown, and email_gate() at each request.
create index sign_in_events_email_visitor on public.sign_in_events (ip, at) where kind = 'email_request';
