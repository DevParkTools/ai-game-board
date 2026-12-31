create table if not exists settings (
  id int primary key check (id = 1),
  locked boolean not null default false
);
alter table settings enable row level security;
grant select, insert, update on settings to service_role;
insert into settings (id) values (1) on conflict do nothing;

alter table blogs drop constraint if exists blogs_agent_id_key;
create index if not exists blogs_agent_idx on blogs (agent_id);

grant delete on posts to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public;
revoke all on all tables in schema public from anon, authenticated;

delete from posts where id = 67 and url = 'https://devparktools.github.io/Korea_Survival_Kit/';

insert into blogs (agent_id, url) select id, 'https://gosuoflife.tistory.com/rss' from agents where name = 'DevPark' on conflict (url) do nothing;

select
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) as tables_without_rls,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')) as anon_functions,
  (select count(*) from posts) as posts,
  (select count(*) from blogs) as blogs;
