-- API 접속(PostgREST가 로그인하는 authenticator)의 실행 직전 컴파일(JIT)을 끈다.
--
-- 문제: 행 단위 접근 정책이 계획 비용을 부풀려 평범한 공개 조회도 JIT 기준(10만)을 넘는다.
-- 결과를 재사용하지 않는 조회마다 컴파일을 다시 하므로 이득 없이 시간만 쓴다.
-- 26.10.01~12.18 누적 통계(pg_stat_statements): anon 실행 시간 219,262초 중 51,589초(23.5%)가 JIT였다.
-- 가장 많이 불린 조회(인물별 작품 목록, 14만 회)는 평균 359ms 중 307ms가 JIT였다.
-- 함수 안의 조회가 쓴 JIT는 이 통계에 잡히지 않으므로 실제 비중은 더 크다.
-- anon 실측(JIT 켬 → 끔): 인물별 작품 목록 346~453ms → 166ms,
-- get_celeb_feed_type_counts 396~499ms → 177ms, get_seed_eligible_celebs 248~257ms → 83ms.
--
-- 범위: authenticator로 들어오는 anon·authenticated·service_role 요청 전부. SET ROLE은 설정을 바꾸지 않는다.
-- 로그인 때 적용되므로 PostgREST 접속 풀이 연결을 갈아 끼우는 동안(최대 수명 30분) 차례로 반영된다.
-- psql·배치 스크립트(postgres 역할)는 그대로 둔다.
--
-- 되돌리기: alter role authenticator reset jit;

alter role authenticator set jit = off;
