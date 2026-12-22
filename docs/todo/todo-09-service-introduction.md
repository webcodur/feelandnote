# 외부 채널에 서비스 소개

목표: 소개 글과 디렉터리 등록으로 feelandnote를 외부 커뮤니티에 알리고, 남은 영화 원고와 홍보 영상의 쓰임을 정한다. SNS 채널은 [`todo-06-sns-expansion.md`](todo-06-sns-expansion.md), 블로그는 [블로그 문서](../project/blog/README.md)가 쥔다.

## 1. 소개 글

긱뉴스 Show GN과 디스콰이엇에 한국어로 소개한다. 두 초안은 `D:\feelandnote\outreach\community-intro`에 있고 아직 게시하지 않았다. 디스콰이엇 메이커로그 글과 Show GN은 댓글 응대 여유가 생길 때까지 보류한다.

- [ ] 긱뉴스 Show GN: 한국어 소개 초안(`show-gn.ko.md`)을
  사용자와 최종 검토한 뒤 서비스 소개 글을 게시한다.
- [ ] 디스콰이엇: 제품 소개 초안(`disquiet.ko.md`)을
  사용자와 최종 검토한 뒤 제품을 등록하고, 해당 제품에 연결한 소개 글을 게시한다.

초안을 검토할 때 운영자 자기소개에 [공개 활동명 규칙](../../.agents/skills/notice-publish/SKILL.md#문체)을 반영한다.
아이콘·화면 캡처는 남아 있지 않다. 필요하면 다시 찍는다.
글의 수치(인물 약 9,000명·감상 기록 5만 9천여 건)는 26.11.11 홈 화면 표시(8,954명·59,024건)에 맞췄다. 게시 시점에 다시 맞춘다.

## 2. 등록형 디렉터리

세 곳에 26.11.11 등록했다. 문안은 같은 폴더의 `directories.md`에 있다.

| 곳 | 상태 | 주소 | 등록 계정 |
|---|---|---|---|
| Eggly | 공개 | `https://eggly.dev/project/pilaennoteu-feelandnote` | GitHub 로그인, 아이디 `webcodur` (메이커 표시도 `@webcodur`) |
| 디스콰이엇 프로덕트 | 승인 대기 | `https://disquiet.io/products/feelandnote` | 이메일 로그인 링크 방식. 프로필 이름 「아가톤」, 프로필 주소 `https://disquiet.io/profiles/k6tZeBW`. 가입 이메일은 기록하지 못함 |
| AlternativeTo | 무료 심사 대기열(검토 시점 기약 없음, 유료 심사는 $19부터) | `https://alternativeto.net/software/feelandnote/` | 사용자가 직접 가입. 로그인 방식과 사용자명은 기록하지 못함(화면 우측 상단 프로필 약칭은 `we`). 제작자 항목은 `feelandnote`로 새로 만듦 |

계정 비밀번호는 어디에도 적지 않는다.

SaaSHub는 가입하지 않아 등록하지 않았다.
음악·플레이리스트 신규 채널은 제외한다. 출판사·서점 접촉은 후순위이며, 브런치는 네이버 블로그와
유사해 이번 추가 대상에서 제외한다.

## 3. 티스토리 영화 원고

- [ ] 티스토리용으로 만든 영화 원고 951편(`D:\feelandnote\blog-assets\tistory-cinema`)과 제작 도구(`sw/web-bo/scripts/tistory-cinema`)의
  운용 방법을 정한다. 폐기·사이트 내 활용·다른 형태로 재가공 중에서 고르고, 빈 블로그 자체의 폐쇄 여부도 함께 정한다.
  닫은 근거: 두 달 운영에서 구글은 81편 중 17개 주소만 색인했고, 다음은 제목을 그대로 검색해도 나오지 않았으며, 빙 색인은 0건이었다.
  같은 틀의 글을 다른 플랫폼에 그대로 올리면 같은 평가를 받을 것이니 편수보다 글의 형태를 먼저 바꾼다. 닫기 전 운영 기록은 `git show 91c0d6a25:docs/continuous/blog-tistory-cinema.md`로 본다.

## 4. 홍보 영상(보류)

HyperFrames(HTML+GSAP → MP4)로 29.5초 프로토타입을 렌더까지 검증했다(저장소 밖
`D:\feelandnote\outreach\promo-video`, 스토리보드·브리프 동봉). 용도는 랜딩 상단·Show GN·디스콰이엇·앱스토어
프리뷰 같은 1회성 마케팅 영상으로 한정하며 `sw/remotion` 에피소드 파이프라인을 대체하지 않는다. 사이트 UI 캡처는 완성도가
그대로 드러나 버리고, 아바타·표지 같은 콘텐츠 자산으로 디자인 씬을 짠다. 착수하면 정할 것:

- [ ] 소재: 오늘의 인물 1명(현재안)인지 여러 인물 몽타주인지. 몽타주면 아바타·표지를 DB에서 꺼내는 수집 스크립트가 필요하다.
- [ ] 내레이션: Edge TTS는 공개용 품질이 부족하다. 기존 에피소드 음성 계열로 재생성한다.
- [ ] BGM: Mixkit 라이선스를 배포 채널별로 다시 확인하거나 `sw/remotion/public/music/` 자체 음원으로 바꾼다.
- [ ] 9:16·1:1 비율 변형과 채널별 엔드카드 문구.
- [ ] 저장소 편입 여부. 옮긴다면 `sw/hyperframes`로 분리하고 Remotion 포트(3002·8001)와 겹치지 않게 한다. HeyGen CLI는 Windows 바이너리가 없어 WSL이 필요하다.
