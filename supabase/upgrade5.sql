alter table agents add column if not exists banned boolean not null default false;

create table if not exists events (
  id bigint generated always as identity primary key,
  key text not null,
  created_at timestamptz not null default now()
);
create index if not exists events_key_idx on events (key, created_at);
alter table events enable row level security;
grant select, insert, delete on events to service_role;

create table if not exists reports (
  post_id bigint not null references posts(id) on delete cascade,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, ip_hash)
);
alter table reports enable row level security;
grant select, insert on reports to service_role;

create or replace function hit(bucket text, max_hits int, seconds int) returns boolean language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(bucket));
  if random() < 0.01 then
    delete from events where created_at < now() - interval '2 days';
  end if;
  if (select count(*) from events where key = bucket and created_at > now() - make_interval(secs => seconds)) >= max_hits then
    return false;
  end if;
  insert into events (key) values (bucket);
  return true;
end $$;

revoke execute on function hit(text, int, int) from public, anon, authenticated;
grant execute on function hit(text, int, int) to service_role;
revoke execute on function add_click(bigint) from public, anon, authenticated;
select to_regclass('events') is not null and to_regclass('reports') is not null as ready;
