-- Pool Practice: members, drills, sharing and pictures.
-- Every rule about who may see or change what is enforced here, not in the app.

-- People ---------------------------------------------------------------------

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null,
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  -- Set when an admin removes someone. Their drills are kept in case they come back.
  removed_at timestamptz
);

create table public.invites (
  email text primary key check (email = lower(trim(email)) and email like '%_@_%' and length(email) <= 254),
  is_admin boolean not null default false,
  invited_at timestamptz not null default now()
);

-- Drills ---------------------------------------------------------------------

create table public.drills (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  -- The drill exactly as the app saves it, including its own version number.
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) <= 300000),
  updated_at timestamptz not null default now()
);
create index drills_owner on public.drills (owner_id);

create table public.favourites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  drill_id uuid not null references public.drills (id) on delete cascade,
  primary key (user_id, drill_id)
);
create index favourites_drill on public.favourites (drill_id);

create table public.attempts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  drill_id uuid not null references public.drills (id) on delete cascade,
  at timestamptz not null,
  successes integer not null check (successes >= 0),
  tries integer not null check (tries between 1 and 1000),
  note text not null default '' check (length(note) <= 500),
  check (successes <= tries)
);
create index attempts_user on public.attempts (user_id);
create index attempts_drill on public.attempts (drill_id);

-- The picture itself is in storage, at <drill id>/<picture id>.jpg
create table public.drill_images (
  id uuid primary key,
  drill_id uuid not null references public.drills (id) on delete cascade,
  added_at timestamptz not null default now(),
  width integer not null check (width between 1 and 20000),
  height integer not null check (height between 1 and 20000)
);
create index drill_images_drill on public.drill_images (drill_id);

-- Questions the rules ask -----------------------------------------------------

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()) and removed_at is null)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()) and removed_at is null and is_admin)
$$;

-- Rules -----------------------------------------------------------------------

alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.drills enable row level security;
alter table public.favourites enable row level security;
alter table public.attempts enable row level security;
alter table public.drill_images enable row level security;

create policy "Admins see every member" on public.members for select to authenticated
  using ((select public.is_admin()));

create policy "Admins see invites" on public.invites for select to authenticated
  using ((select public.is_admin()));
create policy "Admins cancel invites" on public.invites for delete to authenticated
  using ((select public.is_admin()));

create policy "Members see their own and public drills" on public.drills for select to authenticated
  using ((select public.is_member()) and (owner_id = (select auth.uid()) or visibility = 'public'));
-- New drills always start private. Sharing one is a separate change.
create policy "Members add their own private drills" on public.drills for insert to authenticated
  with check ((select public.is_member()) and owner_id = (select auth.uid()) and visibility = 'private');
create policy "Creators change their drills" on public.drills for update to authenticated
  using ((select public.is_member()) and owner_id = (select auth.uid()))
  with check ((select public.is_member()) and owner_id = (select auth.uid()));
create policy "Creators and admins delete drills" on public.drills for delete to authenticated
  using ((select public.is_member()) and (owner_id = (select auth.uid()) or (select public.is_admin())));

-- Looking up a drill inside a rule applies the drill rules above, so only drills you may see are found.
create policy "Members see their own favourites" on public.favourites for select to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));
create policy "Members favourite drills they can see" on public.favourites for insert to authenticated
  with check (
    (select public.is_member()) and user_id = (select auth.uid())
    and exists (select 1 from public.drills d where d.id = drill_id)
  );
create policy "Members remove their own favourites" on public.favourites for delete to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));

create policy "Members see their own attempts" on public.attempts for select to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));
create policy "Members log attempts at drills they can see" on public.attempts for insert to authenticated
  with check (
    (select public.is_member()) and user_id = (select auth.uid())
    and exists (select 1 from public.drills d where d.id = drill_id)
  );
create policy "Members delete their own attempts" on public.attempts for delete to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));

create policy "Pictures follow their drill" on public.drill_images for select to authenticated
  using (exists (select 1 from public.drills d where d.id = drill_id) or (select public.is_admin()));
create policy "Creators add pictures" on public.drill_images for insert to authenticated
  with check (exists (select 1 from public.drills d where d.id = drill_id and d.owner_id = (select auth.uid())));
create policy "Creators remove pictures" on public.drill_images for delete to authenticated
  using (exists (select 1 from public.drills d where d.id = drill_id and d.owner_id = (select auth.uid())));

-- Things members may ask for ---------------------------------------------------

-- Call after signing in. Turns an invite into a membership. Returns null without one.
create function public.join_club() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  person public.members;
  google jsonb;
  invite public.invites;
begin
  if me is null then
    raise exception 'Sign in first.';
  end if;
  select * into person from public.members where user_id = me and removed_at is null;
  if not found then
    -- Only an address that Google itself has checked can use an invite.
    select identity_data into google from auth.identities
      where user_id = me and provider = 'google' and (identity_data ->> 'email_verified')::boolean
      limit 1;
    delete from public.invites where email = lower(google ->> 'email') returning * into invite;
    if not found then
      return null;
    end if;
    insert into public.members (user_id, email, name, is_admin)
      values (me, invite.email, left(coalesce(nullif(trim(google ->> 'full_name'), ''), nullif(trim(google ->> 'name'), ''), split_part(invite.email, '@', 1)), 80), invite.is_admin)
      on conflict (user_id) do update
        set email = excluded.email, name = excluded.name, is_admin = excluded.is_admin, removed_at = null, joined_at = now()
      returning * into person;
  end if;
  return jsonb_build_object('id', person.user_id, 'name', person.name, 'isAdmin', person.is_admin);
end
$$;

-- Names for "By ..." lines. Email addresses stay with the admins.
create function public.member_names() returns table (user_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.name from public.members m where public.is_member()
$$;

create function public.invite_member(address text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(trim(address));
begin
  if not public.is_admin() then
    raise exception 'Only an admin can invite members.' using errcode = '42501';
  end if;
  if exists (select 1 from public.members m where m.email = wanted and m.removed_at is null) then
    raise exception 'That person is already a member.';
  end if;
  insert into public.invites (email) values (wanted) on conflict (email) do nothing;
end
$$;

create function public.remove_member(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can remove members.' using errcode = '42501';
  end if;
  if person = auth.uid() then
    raise exception 'You cannot remove yourself.';
  end if;
  update public.members set removed_at = now(), is_admin = false where user_id = person and removed_at is null;
end
$$;

-- For the admin's backup. This is the only way to read other members' private drills.
create function public.all_drills() returns table (id uuid, owner_id uuid, visibility text, data jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can back up every drill.' using errcode = '42501';
  end if;
  return query select d.id, d.owner_id, d.visibility, d.data from public.drills d;
end
$$;

-- Who may use what --------------------------------------------------------------
-- Visitors who are not signed in get nothing at all.

revoke all on public.members, public.invites, public.drills, public.favourites, public.attempts, public.drill_images
  from public, anon, authenticated;
grant select on public.members to authenticated;
grant select, delete on public.invites to authenticated;
grant select, delete on public.drills to authenticated;
grant insert (id, data, updated_at), update (id, data, updated_at, visibility) on public.drills to authenticated;
grant select, insert, delete on public.favourites, public.attempts, public.drill_images to authenticated;

revoke execute on function
  public.is_member(), public.is_admin(), public.join_club(), public.member_names(),
  public.invite_member(text), public.remove_member(uuid), public.all_drills()
  from public, anon;
grant execute on function
  public.is_member(), public.is_admin(), public.join_club(), public.member_names(),
  public.invite_member(text), public.remove_member(uuid), public.all_drills()
  to authenticated;

-- Pictures ------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('drill-images', 'drill-images', false, 5242880, array['image/jpeg']);

create policy "Drill pictures follow their drill" on storage.objects for select to authenticated
  using (
    bucket_id = 'drill-images'
    and (exists (select 1 from public.drills d where d.id::text = (storage.foldername(name))[1]) or (select public.is_admin()))
  );
create policy "Creators upload drill pictures" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'drill-images'
    and exists (
      select 1 from public.drills d
      where d.id::text = (storage.foldername(name))[1] and d.owner_id = (select auth.uid())
    )
  );
create policy "Creators and admins delete drill pictures" on storage.objects for delete to authenticated
  using (
    bucket_id = 'drill-images'
    and (
      (select public.is_admin())
      or exists (
        select 1 from public.drills d
        where d.id::text = (storage.foldername(name))[1] and d.owner_id = (select auth.uid())
      )
    )
  );
