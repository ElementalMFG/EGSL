-- It reads the clock, which moves within a statement, so it is not stable (a warning of the database lint).
alter function public.email_requests_today() volatile;
