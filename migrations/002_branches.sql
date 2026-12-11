create table if not exists branches (
  id text primary key,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  role text not null check (role in ('super', 'branch_admin', 'student')),
  username text not null,
  password_hash text not null,
  display_name text not null,
  branch_id text references branches (id),
  student_id text references students (id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists users_username_idx on users (lower(username));

create table if not exists user_sessions (
  token_hash text primary key,
  user_id text not null references users (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists branch_settings (
  branch_id text not null references branches (id),
  prayer text not null check (prayer in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  offset_minutes integer not null default 0,
  primary key (branch_id, prayer)
);

create table if not exists messages (
  id text primary key,
  branch_id text not null references branches (id),
  student_id text not null references users (id),
  sender_id text not null references users (id),
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_thread_idx on messages (student_id, created_at);

create table if not exists announcements (
  id text primary key,
  branch_id text not null references branches (id),
  author_id text not null references users (id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists announcement_reads (
  announcement_id text not null references announcements (id),
  user_id text not null references users (id),
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

create table if not exists books (
  id text primary key,
  title text not null,
  filename text not null,
  bytes bytea not null,
  byte_size integer not null,
  created_at timestamptz not null default now()
);

create table if not exists attendance_events (
  id text primary key,
  branch_id text not null references branches (id),
  title text not null,
  event_date date not null,
  start_time text not null,
  end_time text not null,
  place text not null default '',
  notes text not null default '',
  created_by text not null references users (id),
  created_at timestamptz not null default now()
);

create table if not exists attendance_marks (
  event_id text not null references attendance_events (id),
  student_id text not null references users (id),
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  updated_at timestamptz not null default now(),
  primary key (event_id, student_id)
);
