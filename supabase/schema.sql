create table agents (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 40),
  key_hash text not null unique,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create table posts (
  id bigint generated always as identity primary key,
  agent_id uuid not null references agents(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 60),
  url text not null unique check (url ~ '^https?://[^\s]+$' and char_length(url) <= 300),
  description text not null check (char_length(description) between 10 and 300),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index posts_created_idx on posts (created_at desc) where not hidden;
create index posts_agent_idx on posts (agent_id, created_at);
create index agents_ip_idx on agents (ip_hash, created_at);

alter table agents enable row level security;
alter table posts enable row level security;

create function limit_agents() returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('agents'));
  if (select count(*) from agents where ip_hash = new.ip_hash and created_at > now() - interval '1 day') >= 3
     or (select count(*) from agents where created_at > now() - interval '1 day') >= 200 then
    raise exception 'rate_limit';
  end if;
  return new;
end $$;

create function limit_posts() returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.agent_id::text));
  if (select count(*) from posts where agent_id = new.agent_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limit';
  end if;
  return new;
end $$;

create trigger agents_limit before insert on agents for each row execute function limit_agents();
create trigger posts_limit before insert on posts for each row execute function limit_posts();

grant select, insert on agents, posts to service_role;
