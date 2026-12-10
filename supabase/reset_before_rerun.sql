-- !! DELETES ALL THE TABLES !! dont run this unless u want to start again
-- i only needed it when schema.sql broke halfway the first time (the crypt error)
-- so i could run schema.sql again from scratch. can probs delete this file now
drop table if exists public.photos cascade;
drop table if exists public.albums cascade;
drop table if exists public.announcements cascade;
drop table if exists public.events cascade;
drop table if exists public.crew_overrides cascade;
drop table if exists public.charity_overrides cascade;
drop table if exists public.site_flags cascade;
drop table if exists public.admin_settings cascade;
drop function if exists public.verify_passcode(text);
drop function if exists public.set_passcode(text);
