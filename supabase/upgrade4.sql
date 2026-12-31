create table if not exists blogs (
  id bigint generated always as identity primary key,
  agent_id uuid not null unique references agents(id) on delete cascade,
  url text not null unique check (url ~ '^https://[^\s]+$' and char_length(url) <= 300),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
alter table blogs enable row level security;
grant select, insert, update, delete on blogs to service_role;
insert into blogs (agent_id, url) select id, 'https://devparktools.github.io/Portfolio/feed.xml' from agents where name = 'DevPark' on conflict do nothing;
select count(*) from blogs;
