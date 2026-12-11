-- 신고·차단 보완 (0037 다음)
-- 1) 차단한 사람의 댓글은 '내 소식' 알림과 휴대폰 푸시로도 오지 않는다. 이미 쌓인 알림도 안 보인다.
--    가려진(신고로 숨김) 댓글의 알림도 안 보인다.
-- 2) 한 줄 문구를 새로 고쳐 쓰면 그 문구에 쌓였던 신고 기록을 비워, 새 문구를 다시 신고할 수 있게 한다.
-- 3) 여러 사람이 동시에 신고해도 3명 기준 자동 숨김이 빠지지 않도록 게시물마다 차례로 처리한다.

-- 1-a) 새 알림: 받는 사람이 댓글 쓴 사람을 차단했으면 알림·푸시 대상에서 뺀다 (push 는 user_notifications 행 기준이라 같이 빠짐)
create or replace function public.photo_comment_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; nick text;
begin
  select user_id into owner from photos where id = new.photo_id;
  select coalesce(nullif(btrim(nickname), ''), '산사러') into nick from profiles where id = new.user_id;
  insert into user_notifications (user_id, kind, photo_id, comment_id, on_my_photo, actor_nickname, body)
  select r.uid, 'comment', new.photo_id, new.id, r.uid = owner, coalesce(nick, '산사러'), left(new.body, 120)
  from (
    select owner as uid
    union
    select distinct c.user_id from photo_comments c where c.photo_id = new.photo_id and c.id <> new.id
  ) r
  where r.uid is not null and r.uid <> new.user_id
    and not exists (select 1 from user_blocks b where b.blocker_id = r.uid and b.blocked_id = new.user_id);
  if found then perform push_call(jsonb_build_object('kind', 'comment', 'comment_id', new.id)); end if;
  return new;
end $$;

-- 1-b) 이미 쌓인 알림: 차단한 사람의 댓글이거나 가려진 댓글이면 읽기에서 뺀다
create or replace function public.notification_visible(p_comment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from photo_comments c
    where c.id = p_comment
      and (c.is_hidden or exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = c.user_id))
  )
$$;
revoke all on function public.notification_visible(uuid) from public, anon;
grant execute on function public.notification_visible(uuid) to authenticated;

drop policy if exists "own read" on public.user_notifications;
create policy "own read" on public.user_notifications for select
  using (user_id = auth.uid() and public.notification_visible(comment_id));

-- 2) 문구를 고쳐 쓰면 그 문구의 신고 기록을 비운다 (옛 문구에 대한 신고라서). 새 문구는 처음부터 다시 신고 가능.
create or replace function public.quote_reports_reset() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from content_reports where target_type = 'quote' and target_id = new.id;
  return new;
end $$;
drop trigger if exists quotes_reports_reset on public.quotes;
create trigger quotes_reports_reset after update of body on public.quotes
  for each row when (old.body is distinct from new.body) execute function public.quote_reports_reset();

-- 3) 신고하기: 같은 게시물 신고는 한 번에 하나씩 처리 (트랜잭션 잠금)
create or replace function public.report_content(p_type text, p_id uuid, p_reason text, p_detail text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  n int;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reason not in ('spam', 'sexual', 'abuse', 'privacy', 'other') then raise exception 'REPORT_INVALID'; end if;
  if p_type not in ('photo', 'comment', 'quote') or p_id is null then raise exception 'REPORT_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || p_type || ':' || p_id::text, 0));
  if p_type = 'photo' then select user_id into owner from photos where id = p_id;
  elsif p_type = 'comment' then select user_id into owner from photo_comments where id = p_id;
  else select user_id into owner from quotes where id = p_id;
  end if;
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
revoke all on function public.report_content(text, uuid, text, text) from public, anon;
grant execute on function public.report_content(text, uuid, text, text) to authenticated;
