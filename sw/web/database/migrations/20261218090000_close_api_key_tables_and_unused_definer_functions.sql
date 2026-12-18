-- API 키 관리 화면은 2026-09-20에 코드에서 지워졌는데, 표와 「로그인하면 누구나 전체 관리」 정책이 남아
-- 일반 회원이 REST로 키 13개를 값째 읽고 고칠 수 있었다. 자료는 두고 API 역할의 접근만 닫는다.
-- 정책이 없는 RLS 표는 API 역할에 빈 결과를 주고, service_role·postgres는 RLS를 건너뛴다.
--
-- 함께 정리한다:
--   get_bucket_stats·get_total_storage_size: 어디서도 부르지 않는 소유자 권한 함수. 익명이 저장소 통계를 읽었다.
--   get_database_size·get_table_count: 백오피스 상태 화면(로그인 세션)만 쓴다. 익명 실행을 닫는다.
--
-- 되돌리기:
--   create policy "Authenticated users can manage api_keys" on public.api_keys
--     for all using ((select auth.uid()) is not null);
--   create policy "Authenticated users can manage api_key_usage" on public.api_key_usage
--     for all using ((select auth.uid()) is not null);
--   grant select, insert, update, delete on public.api_keys, public.api_key_usage to anon, authenticated;
--   create function public.get_total_storage_size() returns bigint language sql security definer
--     set search_path to 'public' as $$ select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0)
--     from storage.objects $$;
--   create function public.get_bucket_stats() returns table(bucket_name text, file_count bigint, total_size bigint)
--     language sql security definer set search_path to 'public' as $$ select bucket_id::text, count(*)::bigint,
--     coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0) from storage.objects group by bucket_id order by 1 $$;
--   grant execute on function public.get_database_size(), public.get_table_count() to public;

begin;
set local lock_timeout = '2s';
set local statement_timeout = '5s';

drop policy "Authenticated users can manage api_keys" on public.api_keys;
drop policy "Authenticated users can manage api_key_usage" on public.api_key_usage;
revoke all on table public.api_keys, public.api_key_usage from anon, authenticated;

drop function public.get_bucket_stats();
drop function public.get_total_storage_size();

revoke execute on function public.get_database_size(), public.get_table_count() from public, anon;
grant execute on function public.get_database_size(), public.get_table_count() to authenticated, service_role;

commit;
