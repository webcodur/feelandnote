-- 공개 API 역할에서 앱이 쓰지 않는 표 권한(TRUNCATE·TRIGGER·REFERENCES·MAINTAIN)을 회수한다.
--
-- 기본 권한(default privileges)이 새 표마다 anon·authenticated에 전체 권한을 줘 왔다(public 표 70개 중 68개).
-- TRUNCATE는 행 정책을 거치지 않고, MAINTAIN은 표 잠금(LOCK TABLE)을 허용한다. PostgREST는 이 네 권한을 쓰지 않고, 호출자 권한 함수에도 쓰는 곳이 없다.
-- 조회·쓰기(SELECT·INSERT·UPDATE·DELETE)는 행 정책이 지키므로 그대로 둔다. service_role도 그대로다.
--
-- 앞으로 만드는 표에도 붙지 않게 postgres·db_admin의 기본 권한에서도 뺀다.

begin;

set local lock_timeout = '2s';
set local statement_timeout = '10s';

revoke truncate, trigger, references, maintain on all tables in schema public from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, trigger, references, maintain on tables from anon, authenticated;

alter default privileges for role db_admin in schema public
  revoke truncate, trigger, references, maintain on tables from anon, authenticated;

commit;
