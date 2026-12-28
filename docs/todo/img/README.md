# 이미지 남은 작업

**이미지가 있어야 끝나는 일**만 모았다. 발주서 규격은 [`prod-01-01-image-prompting.md`](../../project/production/prod-01-01-image-prompting.md), 세력도감 테마 표지 원칙은 `faction-image` 스킬이 쥔다.

## 1. 비공개로 등록한 새 인물의 대표사진

비공개 인물은 소개·헤드라인·인물 안내·한마디·가상독백·감상 조사·독서 방식 조사를 갖췄고, [공개 요건](../../project/celeb/celeb-00-02-active-requirements.md) 가운데 대표사진이 남았다. 대상은 DB에서 `publication_status='inactive'`이고 `portrait_url`이 빈 인물로 조회한다. 생성은 사용자가 지시한 뒤에 한다.

- 참조 사진은 `D:/image/_재료/수집/대표사진_참조/`에 있다. `보기.html`이 전원을 한 화면에 보여 주고, `목록.json`이 출처와 1순위 여부를 쥔다. 대표사진 등록을 마치면 이 폴더를 폐기한다.
- 신화·역사 인물은 현재 아바타의 얼굴이 기준이다. 수집한 도상은 복식·상징을 정할 때 쓴다.
- `peter-junger`·`robert-hettinga`는 신원이 확인되는 사진을 구하지 못해 아바타도 비어 있다. `yagamihime`은 얼굴 재료와 복식 자료만 있다.
- `rob-sherman`·`can-celik`은 공개된 나이·졸업 연도를 찾지 못해 생년이 비어 있다. 공개 전에 다시 확인한다.
- `kim-ildoo`(김일두)는 공개하지 않는다. 투자금 도박 의혹이 보도된 인물이므로 대표사진 제작 대상에서도 뺀다.

## 2. 다른 문서에 섞인 이미지 일

문서 전체가 이미지 일은 아니라 제자리에 두고 여기서 가리키기만 한다.

- [`todo-25-founding-myth.md`](../todo-25-founding-myth.md) — 집단 계정 세 곳의 초상을 여럿이 함께 있는 그림으로 바꾸는 일.
- [`todo-23-myth-scenes-handoff.md`](../todo-23-myth-scenes-handoff.md) — 신화·팩션의 주요 장면 제작. 룰북은 [`prod-02-myth-image-captions.md`](../../project/production/prod-02-myth-image-captions.md).

## 3. 도구별 분류

ChatGPT 이미지는 Aside `u1` 프로필의 feelandnote 계정에서 비즈니스 작업공간(「feelandnote님의 워크스페이스」)으로 전환해 만든다. 개인 공간은 무료 요금제다.

| 분류 | 작업 |
|---|---|
| `IMG_NEEDED` | [세력도감 주요 장면](../todo-12-faction-scenes-handoff.md)의 사진 재합성, [신화 주요 장면](../todo-23-myth-scenes-handoff.md)의 새 장면 제작, [신화 화면 인계](../todo-22-myth-handoff.md)의 주요 장면 확장 |
| 지금 가능 — 이미지 생성 없음 | 신화 두 문서의 장면 조사·해설 집필·기존 해설 검수 |
