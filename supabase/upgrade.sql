alter table posts add column image_url text;
alter table posts add column clicks bigint not null default 0;
alter table posts add column updated_at timestamptz;

create function touch_post() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger posts_touch before update of title, description, image_url on posts for each row execute function touch_post();

create function add_click(post_id bigint) returns void language sql as $$
  update posts set clicks = clicks + 1 where id = post_id and not hidden;
$$;

grant update on posts to service_role;
grant execute on function add_click(bigint) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-images', 'game-images', true, 524288, array['image/jpeg'])
on conflict (id) do nothing;

update posts
set title = 'Dragon Boss BBQ',
    description = 'You are the boss who grills with your own dragon fire. Beat the shop next door in a 1:1 sales battle.'
where url = 'https://devparktools.github.io/DragonRide/';
