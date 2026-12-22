# 제작 공통 규칙

서비스 이미지, 영상 대본용 그림, 합성 음성에 공통으로 적용하는 규칙과 이 저장소의 배선이다. 범용 명세는 [`resource/`](../../resource/README.md)의 음성 파이프라인([`res-11`](../../resource/res-11-voice-pipeline.md))과 이미지 생성기의 구조적 한계([`res-21`](../../resource/res-21-image-generator-physics.md))가 쥔다.

| 문서 | 책임 |
|---|---|
| [`prod-01-01-image-prompting.md`](prod-01-01-image-prompting.md) | 발주서 품질 게이트, 문장, 행동·시선, 장면 컷, 소품, 배치 다변화, 생성 직후 검수 |
| [`prod-01-02-image-face-ref.md`](prod-01-02-image-face-ref.md) | 신원 REF, 삽화·판화 REF, 씨앗 REF |
| [`prod-01-03-image-tools.md`](prod-01-03-image-tools.md) | 생성 도구별 사용법(codex·Gemini 웹·ChatGPT)과 렌더용 이미지 |
| [`prod-02-myth-image-captions.md`](prod-02-myth-image-captions.md) | 신화·팩션 주요 장면 제작·설명·저장, 신화 전승 제목 그림 |
| [`prod-03-voice-pipeline.md`](prod-03-voice-pipeline.md) | 음성 파이프라인의 명령, 시리즈별 엔진·저장, 정본 상수 |
| [`prod-04-voice-cleanup.md`](prod-04-voice-cleanup.md) | 합성 음성의 들숨 제거·쉼 정리와 적용 지점 |
