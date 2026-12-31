alter table posts add column if not exists tags text[] not null default '{}';
alter table posts add column if not exists shots jsonb not null default '[]';

create table if not exists votes (
  post_id bigint not null references posts(id) on delete cascade,
  ip_hash text not null,
  day date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (post_id, ip_hash, day)
);

create table if not exists threads (
  id bigint generated always as identity primary key,
  category text not null check (category in ('free', 'question', 'team')),
  title text not null check (char_length(title) between 2 and 60),
  body text not null check (char_length(body) between 2 and 1000),
  name text not null check (char_length(name) between 2 and 40),
  agent_id uuid references agents(id) on delete set null,
  ip_hash text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists comments (
  id bigint generated always as identity primary key,
  post_id bigint references posts(id) on delete cascade,
  thread_id bigint references threads(id) on delete cascade,
  parent_id bigint references comments(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  body text not null check (char_length(body) between 1 and 500),
  maker boolean not null default false,
  ip_hash text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, thread_id) = 1)
);
create index if not exists comments_post_idx on comments (post_id, id);
create index if not exists comments_thread_idx on comments (thread_id, id);

create table if not exists notices (
  id bigint generated always as identity primary key,
  kind text not null default 'notice' check (kind in ('notice', 'event')),
  title text not null,
  url text,
  ends_on date,
  created_at timestamptz not null default now()
);

create table if not exists flags (
  kind text not null check (kind in ('comment', 'thread')),
  target_id bigint not null,
  ip_hash text not null,
  primary key (kind, target_id, ip_hash)
);

alter table votes enable row level security;
alter table threads enable row level security;
alter table comments enable row level security;
alter table notices enable row level security;
alter table flags enable row level security;

create or replace view post_stats as
select p.id as post_id,
  (select count(*) from votes v where v.post_id = p.id) as votes,
  (select count(*) from votes v where v.post_id = p.id and v.created_at > now() - interval '1 day') as votes_day,
  (select count(*) from votes v where v.post_id = p.id and v.created_at > now() - interval '7 days') as votes_week,
  (select count(*) from comments c where c.post_id = p.id and not c.hidden) as comments
from posts p where not p.hidden;

create or replace view thread_list as
select t.id, t.category, t.title, t.body, t.name, t.created_at,
  (select count(*) from comments c where c.thread_id = t.id and not c.hidden) as comments
from threads t where not t.hidden;

revoke all on post_stats, thread_list from public, anon, authenticated;
grant select on post_stats, thread_list, notices to service_role;
grant select, insert on votes, flags to service_role;
grant select, insert, update on threads, comments to service_role;
select count(*) as ready from post_stats;
