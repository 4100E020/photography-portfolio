create schema if not exists studio;
revoke all on schema studio from public;
create table if not exists studio.portfolio (
  id smallint primary key check (id=1),
  revision integer not null default 0,
  draft jsonb,
  saved_at timestamptz,
  published jsonb,
  published_revision integer,
  published_at timestamptz,
  public_images text[] not null default '{}'
);
insert into studio.portfolio(id) values (1) on conflict do nothing;
create table if not exists studio.sessions (
  digest text primary key,
  expires_at timestamptz not null
);
create table if not exists studio.images (
  path text primary key,
  digest text not null,
  created_at timestamptz not null default now()
);
