# 가상 담화(Discourse)

인물이 자기 사상을 1인칭으로 말하고, 다른 인물이 반박하거나 마주 앉아 대담하는 세로 영상 시리즈다. 한 사람의 독백과 여럿의 대담을 한 엔진이 다룬다.

| 문서 | 쥐는 것 |
|---|---|
| [`discourse-00-series.md`](discourse-00-series.md) | 컨셉·원천 자료·고지와 인용 규약·영상 흐름·데이터 모델 판단·편성과 작법·규격·편집기 짜임·경로·시리즈 이름 |
| [`discourse-01-db-integration.md`](discourse-01-db-integration.md) | DB 원본과 렌더 파일 내보내기·손 편집 감시·왕복 검증·음성 길이 소유권 |

- 편집 화면은 web-bo `/discourses`다([web-bo 「가상 담화」](../../apps/apps-01-web-bo.md#39-가상-담화)).
- 엔진은 `sw/remotion/src/compositions/Discourse/`이고, 데이터 모델의 원천은 그 안의 `types.ts`다.
- 남은 일은 [Remotion 남은 작업](../../../todo/todo-31-remotion.md#3-가상-담화)에 있다.
