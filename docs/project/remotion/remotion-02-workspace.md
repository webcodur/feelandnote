# Remotion 작업 공간

Remotion 앱의 코드·데이터 진입점, 자산 보관소와 작업 폴더의 관계, 기본 명령을 쥔다. 시리즈별 규격은 [영상 허브](README.md)의 시리즈 문서가 쥔다.

## 1. 코드·데이터 진입점

| 대상 | 진입점 |
|---|---|
| Remotion 앱 | `sw/remotion/src/` |
| 제작 스크립트 | `sw/remotion/scripts/` |
| 서재 탐방 데이터 | `sw/remotion/public/episodes/` |
| 책과 사람 데이터 | `sw/remotion/public/book-person/` |
| 가상 담화 데이터 | `sw/remotion/public/discourses/` |
| 랭킹 데이터 | `sw/remotion/public/rankings/` |
| 제작 백오피스 | `sw/web-bo/` |

에피소드 폴더 배치와 파일 원본은 각 시리즈 문서가 쥔다.

## 2. 자산 보관소와 작업 폴더

`public/<시리즈>/<편>`의 **실체는 `D:\feelandnote\remotion-assets\<시리즈>\<편>`에 산다.** 작업 중인 편만 `public`에 정션(junction)으로 걸어 두며, Node·Studio·백오피스·파이프라인은 정션 너머를 예전 경로 그대로 읽고 쓴다. Studio가 페이지마다 `public` 전체(수 GB·수만 파일)를 훑는 부담을 없애려고 나눴다. 공유 자산(`music`·`covers`·`common`)과 `_`로 시작하는 폴더·파일은 `public`에 그대로 둔다.

```bash
pnpm --filter remotion assets list [시리즈]        # ● staged(작업 중) · ○ archived(보관소만) · ◆ public-only(실체가 public)
pnpm --filter remotion assets stage episodes elon-musk     # 보관소 편을 작업 폴더에 건다
pnpm --filter remotion assets unstage episodes elon-musk   # 정션만 푼다 — 실체는 남는다
pnpm --filter remotion assets archive episodes <새 편>     # 백오피스가 public에 새로 만든 편을 보관소로 옮기고 되건다
```

- 백오피스에서 새 편을 만들면 실체가 `public`에 생긴다(◆). 작업이 끝나거나 무거워지면 `archive`로 옮긴다.
- 서재 탐방(`episodes`) 백오피스 목록은 `public`을 읽으므로 **걸어 둔 편만 보인다.** 보관소 편을 손대려면 먼저 `stage`.
- 담화(`discourses`)는 git이 파일을 추적한다. 정션 너머로도 git은 파일을 보므로 상태가 바뀌지 않지만, 담화 편을 `unstage`하면 git이 삭제로 본다 — 담화는 걸어 둔 채로 쓴다.
- 렌더 창고(`.render-stage`)는 보관소 옆(`D:\feelandnote\remotion-assets\.render-stage`)에 만든다. 같은 볼륨이라 하드링크가 산다.
- 보관소 위치는 `REMOTION_ASSET_ARCHIVE`로 바꾼다. 다른 컴퓨터에는 보관소가 없으니 `public`에 실체가 그대로 있는 옛 구조로 돈다.

## 3. 주요 명령

```bash
pnpm dev:remotion
pnpm dev:bo
```

렌더·음성·이미지처럼 시리즈별 인자가 필요한 명령은 해당 시리즈 문서를 따른다.

서재 탐방 음성 파이프라인(pronounce → tts → transcribe → align → chunk)의 단계 계약은 [`voice-01-timing-pipeline.md`](book-recommend/voice/voice-01-timing-pipeline.md), 전 시리즈 공통 배선과 명령 인덱스는 [`prod-03-voice-pipeline.md`](../production/prod-03-voice-pipeline.md)가 쥔다.
