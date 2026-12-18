-- 활성 계정의 회원 프로필·기록·활동을 정책이 정한 대로 다른 사람에게 보이게 한다.
--
-- 문제: 세 정책이 「대상 계정이 활성인가」를 user_accounts에서 직접 확인한다. 그런데 user_accounts는
-- 본인 행만 읽을 수 있어(user_accounts_select_own), 남의 계정은 항상 비활성으로 판정됐다.
-- 그 결과 익명 방문자에게 회원 프로필 0건, 일반 회원에게 본인 1건만 보였고(활성 20건),
-- 다른 회원의 기록관 주소(/{회원 ID})가 운영에서 404였다.
--
-- 조치: is_current_account_active()와 같은 방식의 정의자 권한 함수 is_account_active(uuid)를 두고
-- 세 정책이 그 함수로 활성 여부를 묻는다. 공개 범위 조건(공개·팔로워·차단)은 그대로다.
-- 함수는 활성 여부(참·거짓)만 돌려준다. 회원 ID는 기록관 주소로 이미 공개돼 있다.

begin;

set local lock_timeout = '2s';
set local statement_timeout = '5s';

create or replace function public.is_account_active(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog'
as $function$
  select exists (
    select 1
    from public.user_accounts as account
    where account.id = p_account_id
      and account.account_status = 'active'
  );
$function$;

revoke all on function public.is_account_active(uuid) from public;
grant execute on function public.is_account_active(uuid) to anon, authenticated, service_role;

alter policy member_profiles_select_visible on public.member_profiles
  using ((id = (select auth.uid()))
    or (select public.is_admin())
    or public.is_account_active(member_profiles.id));

alter policy records_select_visible on public.records
  using ((select public.is_admin())
    or (user_id = (select auth.uid()))
    or (public.is_account_active(records.user_id)
        and (visibility = 'public'::public.visibility_type
          or (visibility = 'followers'::public.visibility_type and exists (
                select 1 from public.member_member_follows follow_edge
                where follow_edge.follower_member_id = (select auth.uid())
                  and follow_edge.followed_member_id = records.user_id)))
        and not exists (
          select 1 from public.blocks blocked
          where (blocked.blocker_id = (select auth.uid()) and blocked.blocked_id = records.user_id)
             or (blocked.blocker_id = records.user_id and blocked.blocked_id = (select auth.uid())))));

alter policy activity_logs_select_own_or_following on public.activity_logs
  using ((select public.is_admin())
    or (user_id = (select auth.uid()))
    or (exists (
          select 1 from public.member_member_follows follow_edge
          where follow_edge.follower_member_id = (select auth.uid())
            and follow_edge.followed_member_id = activity_logs.user_id)
        and public.is_account_active(activity_logs.user_id)
        and not exists (
          select 1 from public.blocks blocked
          where (blocked.blocker_id = (select auth.uid()) and blocked.blocked_id = activity_logs.user_id)
             or (blocked.blocker_id = activity_logs.user_id and blocked.blocked_id = (select auth.uid())))));

commit;
