# 서비스 화면 (sw/web)

사용자 대면 웹(`sw/web`)의 화면 지도다. 백오피스(`sw/web-bo`)·데이터 파이프라인은 다루지 않는다.

서비스 데이터는 DB 필드와 R2 서비스 리소스를 사용한다. 부가데이터 생성·보관 금지와 반영 뒤 전량 폐기는 [`데이터 원칙`](../data/README.md)을 따른다.

## 1. 문서 목록

| 주소 | 문서 | 영역 | 경로 |
|---|---|---|---|
| 00 | [`service-00-routes-navigation.md`](service-00-routes-navigation.md) | 라우트 그룹·화면 지도·메뉴와 푸터·허브 구성·화면 이름 | `src/app/[locale]/*` |
| 01-01 | [`service-01-01-explore-home.md`](service-01-01-explore-home.md) | 탐색 공통 배너·조작·카드와 인물 모드, 국가별 트렌드, 개별 페이지 | `(main)/explore/*` |
| 01-02 | [`service-01-02-explore-myth.md`](service-01-02-explore-myth.md) | 신화 목록·상세, 신화 주소·그룹·편성 기준 | `(main)/explore/*` |
| 01-03 | [`service-01-03-explore-faction.md`](service-01-03-explore-faction.md) | 도감 용어와 한 줄 정의, 세력도감 | `(main)/explore/*` |
| 02 | [`service-02-library.md`](service-02-library.md) | 작품 | `(main)/explore/works/*` |
| 03-01 | [`service-03-01-curated-structure.md`](service-03-01-curated-structure.md) | 기관 선정의 역할, 데이터 구조, 화면, 미결정 | `(main)/explore/works/curated/*` |
| 03-02 | [`service-03-02-curated-collection.md`](service-03-02-curated-collection.md) | 담을 목록 고르기·수집 도구·작품 연결 | `(main)/explore/works/curated/*` |
| 03-03 | [`service-03-03-curated-operations.md`](service-03-03-curated-operations.md) | 운영 함정, 기관 로고, 목록 연결, 최신 확인 | `(main)/explore/works/curated/*` |
| 04 | [`service-04-celeb-detail.md`](service-04-celeb-detail.md) | 인물 상세의 구획·감상 목록 펼침·작품 소개 | `(main)/celeb/[slug]/*` |
| 05 | [`service-05-profile.md`](service-05-profile.md) | 프로필·기록관 | `(main)/[userId]/*` |
| 06 | [`service-06-agora.md`](service-06-agora.md) | 광장 | `(main)/agora/*` |
| 07 | [`service-07-mascots.md`](service-07-mascots.md) | 불씨·부엉이·사자의 역할, 화면 활용·자산 재사용 | `components/shared/mascots/` 및 각 사용처 |

쉼터(`(main)/rest/*`)는 게임 영역이라 이 묶음에서 제외한다. 게임 문서는 [`docs/games/README.md`](../../games/README.md)에서 찾는다.
