-- 회원·게시 기록 읽기 정책의 관리자 판정을 행마다가 아니라 쿼리당 1회만 실행한다.
--
-- 20261107090000_evaluate_is_admin_once_in_public_read_policies.sql과 같은 조치를 남은 SELECT 정책 8개에 적용한다.
-- is_admin()은 user_accounts를 조회하는 함수라, 감싸지 않으면 읽는 행마다 다시 실행된다.
-- (select ...)로 감싸 InitPlan으로 한 번만 계산한다. 공개 범위·역할·나머지 조건은 그대로다.

begin;

set local lock_timeout = '2s';
set local statement_timeout = '5s';

alter policy activity_logs_select_own_or_following on public.activity_logs
  using ((select public.is_admin())
    or (user_id = (select auth.uid()))
    or (exists (
          select 1 from public.member_member_follows follow_edge
          where follow_edge.follower_member_id = (select auth.uid())
            and follow_edge.followed_member_id = activity_logs.user_id)
        and exists (
          select 1 from public.user_accounts account
          where account.id = activity_logs.user_id and account.account_status = 'active'::text)
        and not exists (
          select 1 from public.blocks blocked
          where (blocked.blocker_id = (select auth.uid()) and blocked.blocked_id = activity_logs.user_id)
             or (blocked.blocker_id = activity_logs.user_id and blocked.blocked_id = (select auth.uid())))));

alter policy celeb_guestbook_select on public.celeb_guestbook_entries
  using ((select public.is_admin())
    or (author_member_id = (select auth.uid()))
    or ((not coalesce(is_private, false)) and exists (
          select 1 from public.celebs
          where celebs.id = celeb_guestbook_entries.celeb_id and celebs.publication_status = 'active'::text)));

alter policy "Admins can view commerce events" on public.commerce_events
  using ((select public.is_admin()));

alter policy member_contents_select_visible on public.member_contents
  using ((select public.is_admin())
    or (member_id = (select auth.uid()))
    or (visibility = 'public'::public.visibility_type)
    or (visibility = 'followers'::public.visibility_type and exists (
          select 1 from public.member_member_follows
          where member_member_follows.follower_member_id = (select auth.uid())
            and member_member_follows.followed_member_id = member_contents.member_id)));

alter policy member_notifications_select on public.member_notifications
  using ((member_id = (select auth.uid())) or (select public.is_admin()));

alter policy member_profiles_select_visible on public.member_profiles
  using ((id = (select auth.uid()))
    or (select public.is_admin())
    or exists (
          select 1 from public.user_accounts account
          where account.id = member_profiles.id and account.account_status = 'active'::text));

alter policy member_score_logs_select on public.member_score_logs
  using ((member_id = (select auth.uid())) or (select public.is_admin()));

alter policy records_select_visible on public.records
  using ((select public.is_admin())
    or (user_id = (select auth.uid()))
    or (exists (
          select 1 from public.user_accounts account
          where account.id = records.user_id and account.account_status = 'active'::text)
        and (visibility = 'public'::public.visibility_type
          or (visibility = 'followers'::public.visibility_type and exists (
                select 1 from public.member_member_follows follow_edge
                where follow_edge.follower_member_id = (select auth.uid())
                  and follow_edge.followed_member_id = records.user_id)))
        and not exists (
          select 1 from public.blocks blocked
          where (blocked.blocker_id = (select auth.uid()) and blocked.blocked_id = records.user_id)
             or (blocked.blocker_id = records.user_id and blocked.blocked_id = (select auth.uid())))));

commit;
