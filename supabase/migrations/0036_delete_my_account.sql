-- 회원 탈퇴 (구글플레이 계정 삭제 요건). 로그인한 본인 계정만 지운다.
-- profiles 를 지우면 예약·샤워·주차·사진·좋아요·댓글·한 줄·응모·알림톡 기록·내 소식이 on delete cascade 로 함께 지워진다.
-- 캠핑 사이트 배정(site_assignments)·빈자리 알림은 user_id 가 null 로 남는다(주문 기록 보존).
-- 사진 파일은 SQL 로 못 지우므로 앱이 먼저 Storage API 로 지운다.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  delete from public.push_subscriptions where user_id = uid;
  delete from public.naver_identities where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
