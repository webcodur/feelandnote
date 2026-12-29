# 독서 방식 이어하기

작성·대조·번역·저장·공개·책장 보완과 계정 운용은 [독서 방식 룰북](../project/celeb/celeb-05-02-reading-way.md)이 쥔다. Gemini에 보내는 규칙은 그 문서의 `<!-- argon -->` 구간만 쓴다. 이 문서는 다음 작업자가 이어 갈 대상만 둔다.

## 1. 현재 상태

- 26.12.26 기준 `REAL`·`BOTH` 미조사 인원은 0명이다. 새 인물이 등록되면 `reading-way-argon.mjs --summary`의 `null`로 센다.
- 책장에 책이 있는 미조사 인물은 감상 기록에 출처가 있어 근거를 찾기 쉽다.
- 다음 대상은 현재 DB로 고른다. 과거 명단·계정 번호·한도 시각이나 삭제된 임시 작업 폴더를 재개 입력으로 쓰지 않는다.
  - 미조사: `celeb_reality`가 `REAL`·`BOTH`이고 `reading_way IS NULL`인 인물.
  - 순서: 룰북 [발송 우선순위](../project/celeb/celeb-05-02-reading-way.md#1-2-발송).
- 블로그 쪽은 `D:/feelandnote/blog-assets/naver-blog/posts.json`의 `readingWay.sourceHash`와 현재 DB 본문의 UTF-8 SHA-256을 비교해 고칠 글을 고른다.

## 2. 재조사 대상

맡을 때 DB 값이 여전히 NULL인지 확인하고, 조사부터 새 대화로 다시 한다. 끝나면 줄을 지운다.

*(26.12.08 확인 기준 이전 대기 14명 모두 DB NULL 해소: 5명 본문 저장 완료로 제거, 9명 `""` 저장으로 아래 「조사 미달로 저장한 인물」로 이동.)*

### 2.1 조사 미달로 저장한 인물

26.11.23~26.12.11에 DB `""`로 확인했다. 판정 기준은 룰북 [조사 미달](../project/celeb/celeb-05-02-reading-way.md#4-2-조사-미달)이다. 사용자가 재조사를 지시할 때 다시 연다.

- 책 독서 근거 없음, 책장 없음: `hanjin` `eun-hwi` `cha-seung-won` `yoo-young-jae` `son-dong-pyo` `dohoon` `oh-sung-jun` `yuha` `ji-su-yeon` `seo-yu-ri` `son-yeon-jae` `yonghoon` `shin-ye-chan` `richard-widmark` `ryan-o'neal` `park-hyo-shin` `kim-ji-mee` `im-chang-jung` `fred-astaire` `edward-g.-robinson` `koo-kwang-mo` `lee-jay-hyun` `cho-yang-ho` `sim-kwon-ho` `hwang-ji-sun` `woohee` `joseph-r.-royer` `shin-lim` `baek-jiheon` `gordon-moore` `pedro-porro` `baek-yebin` `thibault-sottiaux` `ashok-elluswamy` `lee-do-hyun` `no-eul` `philippe-leclerc` `rebekah-kim`
- 책장이 노래·영화·게임뿐이고 독서 근거 없음: `chung-mong-hun` `lee-soo-man`
- 고대 인물이라 현존 사서에 정치·군사 행적만 있고 독서 기록이 없음: `zhongli-mo` `king-zhaoxiang-of-qin` `ji-ling` `hephaestion` `fusu` `wei-yan` `guiguzi` `zhou-tai`
- 중세 화가라 사료에 작품·행적만 있고 독서 기록이 없으며 책장은 유네스코 등재 신청서뿐: `giotto-di-bondone`
- 신화 속 인물이라 독서 기록이 있을 수 없음: `dangun`
- 책 관련 기록이 번역서 출간 경위뿐이고 읽는 방식 근거 없음: `shoo`
- 공개 발언이 없는 지명수배 인물이라 수사 문서뿐이고 독서 기록이 있을 수 없음: `park-jin-hyok`
- 책 기록이 배역 준비로 받은 책 한 권과 대본을 읽었다는 말뿐이고 책장 없음: `lee-jung-shin`
- 독서 근거가 수상 프로필의 「요즘 읽는 책」 한 줄뿐이고 책장 없음: `robyn-denholm`
- 근거가 원문을 열 수 없는 출처뿐: `deborah-kerr`(전문 무단 게재본·잡지 스캔 이미지)
- 원고가 독서 아닌 이야기뿐: `baek-yoon-sik`(시나리오 읽기)
- 이전 재조사 목록에서 `""`로 확정: `jeong-so-young` `laurence-olivier` `karl-malden` `paul-kim` `kim-hae-sook`(대본·SNS 위주) `shin-sang-ok` `aman-madaan`(굿리즈 로그인 제한)
- 이전 판정: `jang-yoon-jeong`

## 3. 재작성 때 쓸 원출처

본문은 저장돼 있다. 그 인물의 글을 고칠 때 아래 출처로 다시 대조한다.

- `patrick-o'shaughnessy`: 2016 독서법 트윗 스레드, David Senra 팟캐스트 녹취(rosetta.to, 우파니샤드 일화). 2014 블로그 주소는 도박 광고 사이트로 넘어가 쓸 수 없다.
- `moon-jae-in`: 한겨레 2023 김언호 대담 https://www.hani.co.kr/arti/politics/politics_general/1075786.html (누나 교과서·보수동 헌책방·『전환시대의 논리』·활자 중독). 『대통령의 독서』는 신동호의 책이고 문재인은 추천만 했다.
- `park-tae-woong`: 알라딘 이벤트 페이지의 본인 글 「박태웅의 말」(유년~AI 시기 독서 이력)과 추천 30권 한 줄 평.
- `tom-bilyeu`: 2020-01-29 트윗 「The best books I read in 2019」(『Can't Hurt Me』 1번, 『The Blank Slate』 4번).
- 사유 기록 없이 재작성 후보로 남은 인물: `jung-seung-je` `hwang-kyo-ahn` `huh-young-man` `na-kyung-won` `duke-of-wellington` `richard-dawkins` `martin-luther`. 현재 본문과 원출처를 대조해 필요한지부터 가린다.

## 4. 배움의 태도 소재

감상 기록이 부실한 인물에게만 붙일 배움 일화를 모은다(규칙은 룰북 [근거가 얇은 인물](../project/celeb/celeb-05-02-reading-way.md#1-4-근거가-얇은-인물)). 출처를 확인한 일화만 적고, 그 인물의 독서 방식을 저장하면 줄을 지운다.

| 인물 | 일화 | 출처 | 상태 |
|---|---|---|---|
| `natwarlal` | 상업학사 과정·증권 중개에서 은행 규정을 익혀 위조와 엮어 사기에 씀 | 위키백과 | 소재 확보 |
| `joey-wong` | 중학생 때 공부 부담을 피하려 전학 | 중문 위키백과 | 소재 확보 |
| `floyd-mayweather-jr` | 아버지·삼촌에게 배운 방어 기술, 트레이너를 아버지에서 삼촌으로 바꿈 | 위키백과 | 소재 확보 |
| `luis-miguel` | 초등 5학년 뒤 가정교사 교육, 독학 소믈리에, 4개 언어 | 위키백과 | 소재 확보 |
| `jang-yoon-jeong` | 연습생 4년, 후배에게 선배·선생님 노래를 공부하라고 조언 | 뉴스엔 201006151553031001 | 소재 확보 |
| `pom-klementieff` | 법학을 접고 쿠르 플로랑, 「30 록」으로 영어 습득 | 위키백과 | 소재 확보 |
| `celine-dion` | 학교를 싫어하고 형제자매에게 배움, 영어를 익혀 영어권 진출 | 위키백과 | 소재 확보 |
| `norman-reedus` | 연기 교육 없이 무대에 섬, 「플로팅」에서 연기가 예술임을 깨달음 | Daily Actor(Metro 인터뷰) | 소재 확보 |
| `ken-rhee` | 고려대 교환학생, 학사장교 시험을 위해 6개월 국어·국사 특별과외 | 문화일보 11204126 | 소재 확보 |

## 5. 고칠 책장 기록

독서 방식 조사 중 근거가 맞지 않는다고 확인한 감상 기록이다. 원출처를 다시 열어 고치거나 지우고, 끝나면 줄을 지운다.

- 다른 책·다른 사람의 기록: `erland-josephson` 『진리의 기둥과 터』, `kad-merad` 『국민 작가』, `john-amos`(인용한 녹취에 본인이 없음)
- 읽었다는 근거가 없음: `zheng-he` 코란, `esai-morales` 유란시아서, `yasuhiro-wada`(홈페이지 주소뿐), `prachi-desai`(아직 읽지 않은 책), `osman-i`(코란 대목 없음)
- 내용이 출처와 어긋남: 리클라이더의 감상(본인 서문과 반대), `william-marshal` 시편(노래 이야기), `pocahontas`(가면극 관람), `charles-boyer`(나이), `rahat`(과장), `park-seung-bok`(본인이 글을 실은 책)
- 출처를 바꿔야 함: `len-sassaman` `jon-postel` `jacob-appelbaum`(무단 전문 사이트), `jake-davis`(인터넷 아카이브 스캔), `matt-leblanc`(복제 주소), `ron-conway` 두 권(2차 추천 목록)

확인·반영·검증이 끝난 항목은 이 문서에서 지운다. 완료 이력이나 원고 사본은 쌓지 않는다.
