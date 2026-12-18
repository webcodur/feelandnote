-- 비어 있는 가상독백 백업 테이블 두 개를 지운다.
--
-- 두 표는 행이 0건이고 코드·마이그레이션 어디서도 읽지 않는다. 복구 원본은 일일 DB 백업이 맡는다.
-- 행이 하나라도 생겼으면 지우지 않고 멈춘다.

begin;

set local lock_timeout = '2s';
set local statement_timeout = '5s';

do $$
begin
  if exists (select 1 from public._backup_virtual_monologue_ko_v1)
     or exists (select 1 from public._backup_virtual_monologue_en_v1) then
    raise exception 'virtual monologue backup tables are not empty; refusing to drop';
  end if;
end
$$;

drop table public._backup_virtual_monologue_ko_v1;
drop table public._backup_virtual_monologue_en_v1;

commit;
