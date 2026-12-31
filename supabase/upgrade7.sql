alter table agents add column if not exists is_admin boolean not null default false;
alter table posts add column if not exists credit text check (credit is null or char_length(credit) between 2 and 40);
alter table flags add column if not exists created_at timestamptz not null default now();

create or replace function limit_posts() returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.agent_id::text));
  if not (select is_admin from agents where id = new.agent_id)
     and (select count(*) from posts where agent_id = new.agent_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limit';
  end if;
  return new;
end $$;

grant update on agents to service_role;
grant delete on reports, flags to service_role;
grant insert, update, delete on notices to service_role;
select count(*) as ready from agents;
