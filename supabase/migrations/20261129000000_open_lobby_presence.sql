create table if not exists public.open_lobby_presence (
    user_id uuid primary key references public.profiles (id) on delete cascade,
    lobby_code text not null check (lobby_code ~ '^[A-HJ-KM-NP-Z2-9]{6}$'),
    expires_at timestamptz not null
  );

create index if not exists open_lobby_presence_expiry
  on public.open_lobby_presence (expires_at);

alter table public.open_lobby_presence enable row level security;

drop policy if exists "Players and friends can view active city sessions" on public.open_lobby_presence;
create policy "Players and friends can view active city sessions"
  on public.open_lobby_presence for select to authenticated
  using (
      expires_at > now()
      and (
        user_id = auth.uid()
        or exists (
          select 1
          from public.friendships f
          where f.user_id = auth.uid()
            and f.friend_id = open_lobby_presence.user_id
        )
      )
    );

drop policy if exists "Players can publish their own city session" on public.open_lobby_presence;
create policy "Players can publish their own city session"
  on public.open_lobby_presence for insert to authenticated
  with check (
      user_id = auth.uid()
      and expires_at > now()
      and expires_at <= now() + interval '1 minute'
    );

drop policy if exists "Players can refresh their own city session" on public.open_lobby_presence;
create policy "Players can refresh their own city session"
  on public.open_lobby_presence for update to authenticated
  using (user_id = auth.uid())
  with check (
      user_id = auth.uid()
      and expires_at > now()
      and expires_at <= now() + interval '1 minute'
    );

drop policy if exists "Players can remove their own city session" on public.open_lobby_presence;
create policy "Players can remove their own city session"
  on public.open_lobby_presence for delete to authenticated
  using (user_id = auth.uid());

grant select on public.open_lobby_presence to authenticated;
grant insert (user_id, lobby_code, expires_at) on public.open_lobby_presence to authenticated;
grant update (lobby_code, expires_at) on public.open_lobby_presence to authenticated;
grant delete on public.open_lobby_presence to authenticated;

do $$
begin
  if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'open_lobby_presence'
    ) then
    alter publication supabase_realtime add table public.open_lobby_presence;
  end if;
end;
$$;
