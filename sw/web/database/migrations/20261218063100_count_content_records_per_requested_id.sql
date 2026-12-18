-- 작품별 인물·회원 감상 수를 요청한 작품마다 인덱스로 센다.
--
-- 문제: SQL 함수는 인자 값을 모른 채 계획을 세운다. content_id = any($1)의 배열 크기를 19행으로 추정해
-- 인물 9,655명 × 감상 11,961건을 이중 루프로 비교했다(1억 1,547만 건 비교 후 폐기).
-- 500건 요청 anon 실측 5.9~7.6초, 일반 계획 재현 14.6초. 26.10.01 이후 평균 1.25초·최대 14.8초.
--
-- 조치: 요청 ID를 먼저 펼치고 ID마다 감상 수를 스칼라 하위 조회로 센다. 계획이 인자 추정에 기대지 않는다.
-- anon 실측: 500건 63~70ms(일반·맞춤 계획 모두).
-- 반환 형태·의미·권한(호출자 권한, 접근 정책 적용)은 그대로다. 기존 함수와 결과 대조:
-- 인기 작품 500건, 임의 작품 500건 + 중복·없는 ID 모두 양방향 차이 0행.

begin;

set local lock_timeout = '2s';
set local statement_timeout = '5s';

create or replace function public.get_content_celeb_user_counts(p_content_ids text[])
returns table(content_id text, celeb_count bigint, user_count bigint)
language sql
stable
set search_path to 'pg_catalog'
as $function$
  select requested.content_id,
         (select count(*)
            from public.celeb_contents as content_row
            join public.celebs as celeb on celeb.id = content_row.celeb_id
           where content_row.content_id = requested.content_id
             and content_row.status = 'FINISHED'
             and celeb.publication_status = 'active')::bigint,
         (select count(*)
            from public.member_contents as content_row
           where content_row.content_id = requested.content_id
             and content_row.status = 'FINISHED')::bigint
  from (
    select distinct unnest(coalesce(p_content_ids, '{}'::text[])) as content_id
  ) as requested;
$function$;

commit;
