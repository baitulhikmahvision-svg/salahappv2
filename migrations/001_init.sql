create table if not exists president (
  id integer primary key check (id = 1),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists students (
  id text primary key,
  name text not null,
  code_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists logs (
  student_id text not null references students (id),
  log_date date not null,
  prayer text not null check (prayer in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  status text not null check (status in ('jamaah', 'individual', 'qaza', 'missed')),
  updated_at timestamptz not null default now(),
  primary key (student_id, log_date, prayer)
);

create index if not exists logs_date_idx on logs (log_date);

create table if not exists settings (
  prayer text primary key check (prayer in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  offset_minutes integer not null default 0
);

insert into settings (prayer, offset_minutes)
values ('fajr', 0), ('dhuhr', 0), ('asr', 0), ('maghrib', 0), ('isha', 0)
on conflict (prayer) do nothing;

create table if not exists sessions (
  token_hash text primary key,
  role text not null check (role in ('president', 'student')),
  student_id text references students (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
