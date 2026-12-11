create table if not exists login_attempts (
  attempt_key text primary key,
  failures integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create unique index if not exists users_one_super_idx on users (role) where role = 'super';
