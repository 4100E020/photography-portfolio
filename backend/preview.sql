create table if not exists studio.preview_layouts (
  key text primary key,
  revision integer not null,
  document jsonb not null
);
revoke all on studio.preview_layouts from public;
