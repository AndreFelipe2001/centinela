create table if not exists sources (
  id text primary key,
  data jsonb not null
);

create table if not exists jobs (
  id text primary key,
  data jsonb not null
);

create table if not exists schedules (
  id text primary key,
  data jsonb not null
);

create table if not exists runs (
  id text primary key,
  data jsonb not null
);

create table if not exists tasks (
  id text primary key,
  data jsonb not null
);

create table if not exists artifacts (
  id text primary key,
  kind text not null,
  location text not null,
  created_at timestamptz not null,
  content_type text not null default 'text/plain',
  data jsonb not null
);

create table if not exists dedupe_keys (
  dedupe_key text primary key,
  run_id text not null,
  created_at timestamptz not null default now()
);
