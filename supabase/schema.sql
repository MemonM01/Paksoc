-- sets up all the database tables for the paksoc website
-- how to use: supabase -> SQL Editor -> New query -> paste this -> Run
-- only need to do it ONCE, then run seed.sql after

-- pgcrypto is for scrambling the passcode so its not saved as plain text.
-- supabase puts it in "extensions" so i have to write extensions.crypt() not just crypt()
-- (this is what broke it the first time lol)
create extension if not exists pgcrypto with schema extensions;

-- ===== the tables =====
-- anyone can read these, only the dashboard can change them (see the bottom)

-- announcements on the whats on bit
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  date date not null,
  pinned boolean not null default false,
  sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- events (coming up)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  date date,
  time text not null default '',
  place text not null default '',
  body text not null default '',
  sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- photo albums
create table public.albums (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date,
  sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- photos, each one belongs to an album
-- on delete cascade = if u delete the album its photos get deleted too
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  caption text not null default '',
  tags text[] not null default '{}',
  storage_path text,      -- where the real uploaded photo is saved (in paksoc-media)
  external_src text,      -- only for the sample photos (theyre just made up coloured squares)
  sample boolean not null default false,
  created_at timestamptz not null default now(),
  constraint photo_has_a_source check (storage_path is not null or external_src is not null)
);
-- makes finding photos in an album faster
create index photos_album_id_idx on public.photos(album_id);

-- committee names/posters changed on the dashboard
create table public.crew_overrides (
  member_id text primary key,        -- same as the id in CONFIG.committee in script.js
  name text,
  has_img boolean not null default false,
  storage_path text,
  updated_at timestamptz not null default now()
);

-- charity links changed on the dashboard
create table public.charity_overrides (
  charity_id text primary key,       -- same as the id in CONFIG.charities in script.js
  org text,
  url text,
  blurb text,
  updated_at timestamptz not null default now()
);

-- random settings for the site (like has the highlight photo been uploaded)
-- it only ever has one row
create table public.site_flags (
  id boolean primary key default true,
  highlight_img boolean not null default false,
  highlight_updated_at timestamptz,
  seeded boolean not null default false,
  constraint site_flags_singleton check (id)
);
insert into public.site_flags (id) values (true);

-- the committee passcode (scrambled). nobody visiting the site can see this table,
-- only the dashboard-api function can
create table public.admin_settings (
  id boolean primary key default true,
  passcode_hash text not null,
  updated_at timestamptz not null default now(),
  constraint admin_settings_singleton check (id)
);
-- starting passcode. CHANGE IT on the dashboard (settings tab) once the site is live
-- because anyone who can see this file knows it!!
insert into public.admin_settings (id, passcode_hash)
  values (true, extensions.crypt('paksoc2627', extensions.gen_salt('bf', 8)));

-- ===== passcode stuff =====
-- checks if a passcode is right (true/false)
create or replace function public.verify_passcode(input text)
returns boolean
language sql security definer set search_path = public, extensions
as $$
  select passcode_hash = extensions.crypt(input, passcode_hash) from public.admin_settings where id = true;
$$;

-- changes the passcode
create or replace function public.set_passcode(input text)
returns void
language sql security definer set search_path = public, extensions
as $$
  update public.admin_settings
    set passcode_hash = extensions.crypt(input, extensions.gen_salt('bf', 8)), updated_at = now()
    where id = true;
$$;

-- supabase lets anyone call functions from the browser by default,
-- so this stops people doing that with the passcode ones. only the dashboard function can use them
revoke all on function public.verify_passcode(text) from public, anon, authenticated;
revoke all on function public.set_passcode(text)    from public, anon, authenticated;
grant execute on function public.verify_passcode(text) to service_role;
grant execute on function public.set_passcode(text)    to service_role;

-- ===== who can do what (row level security) =====
-- turn it on for every table, then everythings blocked unless i allow it
alter table public.announcements     enable row level security;
alter table public.events            enable row level security;
alter table public.albums            enable row level security;
alter table public.photos            enable row level security;
alter table public.crew_overrides    enable row level security;
alter table public.charity_overrides enable row level security;
alter table public.site_flags        enable row level security;
alter table public.admin_settings    enable row level security;

-- let anyone READ these (thats how the website shows stuff)
create policy "public read" on public.announcements     for select using (true);
create policy "public read" on public.events             for select using (true);
create policy "public read" on public.albums              for select using (true);
create policy "public read" on public.photos              for select using (true);
create policy "public read" on public.crew_overrides       for select using (true);
create policy "public read" on public.charity_overrides    for select using (true);
create policy "public read" on public.site_flags           for select using (true);
-- admin_settings has no rule on purpose so nobody can read the passcode.

-- theres no rules for adding/changing/deleting at all, so nobody can do that from the website.
-- the dashboard-api function uses the admin key which skips these rules,
-- and it checks the passcode first. thats the only way stuff gets changed
