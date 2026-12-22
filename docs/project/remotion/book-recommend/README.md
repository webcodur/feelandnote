# 서재 탐방

인물의 추천 도서를 소개하는 영상 시리즈다. 파일명 `br-NN-*`의 두 자리 번호는 묶음 주소이고, 글쓰기 단계(`writer/0~7`)만 실행 순서 번호다.

| 주소 | 영역 | 문서 | 책임 |
|---|---|---|---|
| 00 | 시리즈 규격 | [`br-00-series.md`](br-00-series.md) | 데이터 흐름·BookEntry·제작 절차·에피소드 상태 |
| 01 | 공통 계약 | [`br-01-rules.md`](br-01-rules.md) | 윤리·표지·개발 불변 규칙 |
| 02~05 | 영상 형식 | [`br-02-longform.md`](br-02-longform.md) · [`br-03-shorts.md`](br-03-shorts.md) · [`br-04-shorts-best-cases.md`](br-04-shorts-best-cases.md) · [`br-05-solo.md`](br-05-solo.md) | 롱폼·쇼츠·쇼츠 모범 사례·1권 SOLO |
| 06 | 본서비스 연결 | [`br-06-db-sync.md`](br-06-db-sync.md) | 콘텐츠 ID·감상 관계 연결과 DB 표지 캐시 |
| 10~11 | 편성 | [`br-10-lineup.md`](br-10-lineup.md) · [`br-11-lineup-candidates.md`](br-11-lineup-candidates.md) | 배포 순서·제작 규칙, 후보 전략과 후보 풀 재생성 |
| writer/ | 글쓰기 | [`writer/`](writer/README.md) | 초안부터 번역까지 단계별 규칙 |
| voice/ | 음성 | [`voice/`](voice/README.md) | 타이밍 파이프라인·TTS·보이스 배정·메타데이터 |
| 40~42 | 이미지 | [`br-40-image-requirements.md`](br-40-image-requirements.md) · [`br-41-image-anchor-sync.md`](br-41-image-anchor-sync.md) · [`br-42-shorts-image.md`](br-42-shorts-image.md) | 이미지 요구사항, ko/en 앵커 동기화, 쇼츠 화면 전환 |
| 50~51 | 출력·검수 | [`br-50-render.md`](br-50-render.md) · [`br-51-final-check.md`](br-51-final-check.md) | 렌더 출력과 출품 전 최종 점검 |
| 60 | 파생물 | [`br-60-card-news.md`](br-60-card-news.md) | SNS 카드뉴스 |

이미지 발주 공통 규칙은 [`prod-01-01-image-prompting.md`](../../production/prod-01-01-image-prompting.md), 생성기가 잘 그리는 것과 못 그리는 것의 범용 원리는 [`res-21-image-generator-physics.md`](../../../resource/res-21-image-generator-physics.md)가 쥔다.
