-- Paste this whole file into Supabase -> SQL Editor -> Run (once).

create table if not exists public.kv (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Lock the table so nobody on the internet can read it directly.
-- (Only the app's server, which uses the secret key, can read and write.)
alter table public.kv enable row level security;
