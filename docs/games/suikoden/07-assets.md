# 07. 에셋

인물 초상은 게임 그림이 있으면 그것을, 없으면 명부의 `avatar_url`을 쓴다. 그림이 있는 인물은 `lib/game/suikoden/painted.ts`가 알고 `roster.ts`가 고른다. 둘 다 없거나 로딩에 실패하면 `Portrait`가 이름 표지로 대체한다. 별도 인종·성별 템플릿 초상을 만들지 않는다.

## 게임 그림

화풍은 먹선에 광물 물감을 얹은 역사 삽화 하나다. 기준 그림은 `D:\feelandnote\game-assets\cheondo\ref\style.png`이고, 원본은 같은 폴더의 `raw/`에 둔다.

- 인물은 `scripts/game/cheondo-portraits.py`의 `plan`이 명부 초상을 참고 그림으로 묶어 여섯 명씩 발주서를 쓰고, `cut`이 잘라 `public/images/game/suikoden/heroes/`(작은 판은 `s/`)에 넣고 `painted.ts`를 다시 쓴다.
- 장면은 `scenes`가 줄여 `story/`(이야기·만남·결말)와 `fields/`(지역별 합전 마당)에 넣는다. 장면 이름은 `story.ts`의 `SceneKey`와 같다.
- 발주는 `scripts/game/gemini-art.ego.mjs`가 한다. 계정과 속도는 `scripts/browser/gemini-accounts.mjs`가 정한다. 정책 화면이 뜨면 모든 계정을 멈춘다. 멈추면 같은 발주서(`job/heroes-*.json`)를 다시 넘긴다. 받은 묶음은 건너뛰고 이어 그린다.
- 얼굴을 그리지 않는 인물과 근현대 인물은 스크립트의 `NO_FACE`·`LAST_BIRTH`로 뺀다. 잘못 나온 인물은 `job/skip.json`에 적어 뺀다.

영토 그림 선택은 `ui/art.ts`의 `territoryArt()`가 담당한다. 도시 그림이 없으면 지역 그림을 사용하고, 둘 다 없으면 그림 주소를 만들지 않는다. 게임은 `public/images/game/suikoden/banners/`의 WebP를 읽는다. `territories/`·`regions/`의 PNG는 그 제작 원본이다.

지도는 `map/WorldMap.tsx`가 지형과 영토·세력·인물 표지를 그리고, 산줄기·모래벌·숲의 자리는 `map/terrain.ts`가 쥔다. 도읍에는 군주 얼굴을, 다른 땅에는 성을 세운다. 전투 효과는 화면의 SVG·CSS를 사용한다. 움직임을 줄이는 기기 설정도 따른다.

음악 경로·페이즈 배정·효과음 배정은 `hooks/useSuikodenAudio.ts`가 쥔다. 천도 전용 BGM, 패권의 전투곡, 공용 승패곡과 `public/assets/common/`의 기존 효과음을 공용 게임 오디오 엔진으로 재생한다. 음악·효과음 음소거는 각각 제어한다.

인물 대사와 한마디는 `celeb_dialogues`에서 현재 화면에 필요한 인물만 읽는다. 대사 음원은 공용 `getVoiceUrl()`과 DB 음성 버전으로 찾으며, 새 음성을 합성하지 않는다.
