-- 신고·차단 (구글플레이 '사용자 제작 콘텐츠' 정책: 앱 안 신고 기능 + 사용자 차단 기능)
-- 사진·댓글·한 줄 문구를 신고할 수 있고, 다른 사람을 차단하면 그 사람의 사진·댓글·문구가 내 화면에서 사라진다.
-- 서로 다른 3명이 신고한 게시물은 관리자가 보기 전에 먼저 숨긴다. 관리자는 /admin '신고' 탭에서 숨김 확정 또는 문제없음 처리.

-- 1) 댓글에도 숨김 표시 (사진·문구와 같은 방식)
alter table public.photo_comments add column if not exists is_hidden boolean not null default false;
drop policy if exists "public read" on public.photo_comments;
create policy "public read" on public.photo_comments for select using (not is_hidden or user_id = auth.uid() or is_admin());

-- 2) 신고
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('photo', 'comment', 'quote')),
  target_id uuid not null,
  target_user_id uuid references public.profiles(id) on delete set null,
  reason text not null check (reason in ('spam', 'sexual', 'abuse', 'privacy', 'other')),
  detail text check (detail is null or char_length(detail) <= 300),
  status text not null default 'open' check (status in ('open', 'hidden', 'dismissed')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  unique (reporter_id, target_type, target_id)
);
create index if not exists content_reports_target_idx on public.content_reports (target_type, target_id);
create index if not exists content_reports_status_idx on public.content_reports (status, created_at desc);
alter table public.content_reports enable row level security;
create policy "own or admin read" on public.content_reports for select using (reporter_id = auth.uid() or is_admin());
-- 쓰기는 아래 함수로만

-- 3) 차단
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
create policy "own read" on public.user_blocks for select using (blocker_id = auth.uid());
create policy "own delete" on public.user_blocks for delete using (blocker_id = auth.uid());

-- 신고하기
create or replace function public.report_content(p_type text, p_id uuid, p_reason text, p_detail text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  n int;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reason not in ('spam', 'sexual', 'abuse', 'privacy', 'other') then raise exception 'REPORT_INVALID'; end if;
  if p_type = 'photo' then select user_id into owner from photos where id = p_id;
  elsif p_type = 'comment' then select user_id into owner from photo_comments where id = p_id;
  elsif p_type = 'quote' then select user_id into owner from quotes where id = p_id;
  else raise exception 'REPORT_INVALID'; end if;
  if owner is null then raise exception 'REPORT_TARGET_NOT_FOUND'; end if;
  if owner = uid then raise exception 'REPORT_OWN'; end if;
  insert into content_reports (reporter_id, target_type, target_id, target_user_id, reason, detail)
  values (uid, p_type, p_id, owner, p_reason, nullif(btrim(left(coalesce(p_detail, ''), 300)), ''))
  on conflict (reporter_id, target_type, target_id) do nothing;
  select count(*) into n from content_reports where target_type = p_type and target_id = p_id and status = 'open';
  if n >= 3 then
    if p_type = 'photo' then update photos set is_hidden = true where id = p_id;
    elsif p_type = 'comment' then update photo_comments set is_hidden = true where id = p_id;
    else update quotes set is_hidden = true where id = p_id;
    end if;
  end if;
end $$;

-- 차단·해제
create or replace function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_user is null or p_user = uid then raise exception 'BLOCK_SELF'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception 'BLOCK_NOT_FOUND'; end if;
  insert into user_blocks (blocker_id, blocked_id) values (uid, p_user) on conflict do nothing;
end $$;

-- 내 차단 목록 (상대 닉네임은 profiles 읽기 권한이 없어 함수로 준다)
create or replace function public.my_blocks() returns table (blocked_id uuid, nickname text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.blocked_id, coalesce(nullif(btrim(p.nickname), ''), '산사러'), b.created_at
  from user_blocks b left join profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc
$$;

-- 관리자: 게시물별로 묶은 신고 목록
create or replace function public.admin_reports() returns table (
  target_type text, target_id uuid, target_nickname text, reports int, reasons text[], details text[],
  last_at timestamptz, status text, preview text, is_hidden boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'FORBIDDEN'; end if;
  return query
  select r.target_type, r.target_id,
    coalesce(nullif(btrim(max(p.nickname)), ''), '산사러'),
    count(*)::int,
    array_agg(distinct r.reason),
    array_remove(array_agg(r.detail order by r.created_at desc), null),
    max(r.created_at),
    case when bool_or(r.status = 'open') then 'open' when bool_or(r.status = 'hidden') then 'hidden' else 'dismissed' end,
    coalesce(max(ph.storage_path), max(c.body), max(q.body), '(삭제된 게시물)'),
    coalesce(bool_or(ph.is_hidden), bool_or(c.is_hidden), bool_or(q.is_hidden), true)
  from content_reports r
  left join profiles p on p.id = r.target_user_id
  left join photos ph on r.target_type = 'photo' and ph.id = r.target_id
  left join photo_comments c on r.target_type = 'comment' and c.id = r.target_id
  left join quotes q on r.target_type = 'quote' and q.id = r.target_id
  group by r.target_type, r.target_id
  order by bool_or(r.status = 'open') desc, max(r.created_at) desc
  limit 200;
end $$;

-- 관리자: 처리 (hide = 숨김 확정, dismiss = 문제없음 → 다시 공개)
create or replace function public.admin_handle_report(p_type text, p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare hide boolean;
begin
  if not is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_action not in ('hide', 'dismiss') or p_type not in ('photo', 'comment', 'quote') then raise exception 'REPORT_INVALID'; end if;
  hide := p_action = 'hide';
  if p_type = 'photo' then update photos set is_hidden = hide where id = p_id;
  elsif p_type = 'comment' then update photo_comments set is_hidden = hide where id = p_id;
  else update quotes set is_hidden = hide where id = p_id;
  end if;
  update content_reports set status = case when hide then 'hidden' else 'dismissed' end, handled_at = now()
  where target_type = p_type and target_id = p_id;
end $$;

-- 관리자 탭 배지용: 처리 안 한 신고 게시물 수
create or replace function public.admin_open_reports() returns int
language sql stable security definer set search_path = public as $$
  select case when is_admin() then (select count(distinct (target_type, target_id))::int from content_reports where status = 'open') end
$$;

revoke all on function public.report_content(text, uuid, text, text), public.block_user(uuid), public.my_blocks(),
  public.admin_reports(), public.admin_handle_report(text, uuid, text), public.admin_open_reports() from public, anon;
grant execute on function public.report_content(text, uuid, text, text), public.block_user(uuid), public.my_blocks(),
  public.admin_reports(), public.admin_handle_report(text, uuid, text), public.admin_open_reports() to authenticated;
