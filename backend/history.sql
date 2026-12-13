create table if not exists studio.releases (
 revision integer primary key,
 released_at timestamptz not null,
 content jsonb not null
);
insert into studio.releases select published_revision,published_at,published from studio.portfolio
where published is not null on conflict do nothing;
create or replace function studio.archive_release() returns trigger language plpgsql as $$
begin
 insert into studio.releases values(new.published_revision,new.published_at,new.published) on conflict do nothing;
 delete from studio.releases where revision in (select revision from studio.releases order by revision desc offset 10);
 return new;
end
$$;
create or replace trigger archive_release after update of published on studio.portfolio
for each row when (new.published is not null) execute function studio.archive_release();
