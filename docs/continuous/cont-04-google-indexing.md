# 검색엔진 색인·수집 신청

일일 작업은 [SEO 실행 규칙](../project/operations/ops-02-03-seo-search-engines.md#11-일일-seo-실행)을 따른다. 이 문서는 현재 검색 문제, 엔진별 재개 위치, 남은 대기열을 쥔다. 엔진 행은 회차마다 교체하고, 미확정 주소는 해결될 때까지 둔다. 시각은 KST, 경로는 `https://feelandnote.com` 기준이다.

## 1. 현재 검색 문제 (2026-12-15 확인)

- **네이버 노출 급감, 원인 미확인.** 일일 노출이 10-28 31,157에서 10-30 1,586으로 떨어졌고 11-10 167이 바닥이었다. 12-14 집계 최근 30일은 클릭 1.1천(-55%)·노출 12.5만(-71.5%)·CTR 0.8%다. 11-03에 [공식 사이트 미노출 제보](https://help.naver.com/inquiry/input.help?categoryNo=17727&lang=ko&serviceNo=30010)를 접수했고, 11-25부터 네이버에는 한국어 주소만 낸다. [10-28 통계 변경 공지](https://blog.naver.com/naver_webmaster/224456824688)가 표시 변경 범위를 설명한다.
- **Google 실적**은 최근 28일(11-15~12-12 PT) 클릭 3·노출 643·CTR 0.47%·평균 게재순위 37.2다. 페이지 색인 보고서(12-11 집계)는 색인 718·미색인 1,784(발견됨 1,667·크롤링됨 72·리디렉션 31·NOINDEX 7·404 6·robots.txt 1)이다.
- **브랜드 검색**: `feelandnote`는 Google·네이버·Bing 모두 첫 결과가 홈페이지다. `필앤노트`는 Bing 첫 결과, 네이버 유튜브 다음(홈페이지와 하위 링크), Google에서는 유튜브·디스콰이엇 다음에 홈페이지가 나온다. Google의 「브랜드명 + 인물」 검색에서는 표본 첫 화면에 자체 도메인이 없다. 홈페이지(12-14 12:24:57 크롤)와 표본 상세는 Google에서 색인·크롤·정본 모두 정상이다.

| 표본 | Google (2026-12-15) | 네이버 (2026-12-15) |
|---|---|---|
| 빌 게이츠 | 색인, 마지막 크롤 12-02 05:39:06. `site:` 제목은 책 227권, 운영은 224권. 브랜드명 포함 검색 첫 화면에는 자체 도메인 없음 | `site:` 제목과 설명에 책 177권이 남아 있다. 브랜드명 포함 검색에는 `/explore/directory/entrepreneur`·`/explore`가 나온다 |
| 다리오 아모데이 | 색인, 마지막 크롤 11-26 18:35:48. `site:` 제목은 운영과 같은 책 5권 | `site:` 제목은 구 문구(감상한 책 5권), 소개는 운영과 같다 |
| 젠슨 황 | 색인, 마지막 크롤 10-12 18:16:40. `site:` 제목은 책 5권, 운영은 8권 | `site:` 제목은 책 8권 |

네이버 `site:` 결과의 표본 대표사진 3개는 운영 URL 버전(`3wwyo4`·`kb6kca`·`18p5h0`)과 같다.

## 2. 사이트맵·Bing (2026-12-15 확인)

- 공개 인물 9,654명과 `naver.xml` 한국어 상세를 전수 대조했다. 누락·추가·중복·영문·hreflang 모두 0이다. `llms.txt`·`sitemaps/contents-0.xml`은 404다.
- Google은 `sitemap.xml`·`core.xml`·`celebs.xml`을 모두 12-15에 다시 읽었고 오류·경고 0이다(`celebs.xml` 운영 838 URL). Bing `sitemap.xml`은 12-13 크롤 Success(발견 1.8K, 오류·경고 0)다. 네이버는 `sitemaps/naver.xml` 1건 등록(11-25), 재읽기 미확인이다.
- [Bing 권고](https://www.bing.com/webmasters/seoreports?siteUrl=https%3A%2F%2Ffeelandnote.com%2F): 높음 1건(사이트맵 누락 페이지, [영문을 IndexNow로 보내지 않는 규칙](../project/operations/ops-02-04-seo-crawl-surface.md#4-indexnow) 유지)·보통 193건(설명문 길이 192건 포함). Site Explorer는 색인 3,752·크롤 오류 0·경고 1,263·제외 196이다. 12-08에 공개 인물 한국어 9,652주소를 [IndexNow](https://www.bing.com/webmasters/indexnow?siteUrl=https%3A%2F%2Ffeelandnote.com%2F)로 통지했다.

## 3. 엔진별 재개 위치

미접수 실존인물 → 가상인물 → 세력·신화 순이고, 이미 접수한 주소의 변경분 재수집은 그 뒤다. 세 엔진 모두 실존인물 미접수가 남았다.

| 엔진 | 마지막 작업·접수 결과 | 마지막 성공 주소 | 실존인물 재개 후보·미확정 |
|---|---|---|---|
| Google | 2026-12-15 17:01:19에 「일일 할당량을 초과하여 이 요청을 처리할 수 없습니다. 내일 다시 제출해 주세요.」 확인. 17:00:42에 1주소(`/celeb/sinb`)를 우선순위 크롤링 대기열에 접수했다(전날 20:33 소진 뒤 24시간 미만 경과). 초기화 시각 미확인 | `/celeb/sinb`(17:00:42) | 실존인물 `/en/celeb/sinb`부터. 이 주소는 한도 초과로 거절. 10-25 묶음 끝 `choi-yena` 뒤에 10-24 묶음 `/celeb/heejin` → 기존 재개 후보 8명. 미확정 0 |
| 네이버 | 2026-12-15 16:59:34에 「사이트별 일간 최대 요청 수를 초과하였습니다.」 확인. 16:54:51~16:59:24에 `mark-duplass`~`arianna-simpson` 한국어 50주소 접수. 최근 5쪽 재조회에서 후보 순서 일치·영문 0·접수 전 최근 50주소와 중복 0 확인. 초기화 시각 미확인 | `/celeb/arianna-simpson`(16:59:24) | 실존인물 `/celeb/steven-sinofsky`부터 한국어만. 이 주소는 한도 초과로 거절. 미확정 0 |
| Bing | 2026-12-15 16:54에 `saigo-takamori`~`diogenes` 한영 100주소 접수. 제출 뒤 CSV 1,100→1,200행, 선정 누락·선정 외 추가·이전 CSV와 중복 0. 잔여 한도 0 | `/en/celeb/diogenes`(16:54) | 실존인물 `/celeb/jia-yi`부터 CSV에 있는 주소 제외. 미확정 0 |

마지막 회차(12-15)는 ego-lite `Web Codur` 로그인 세션과 Search Console API를 썼고, 신청 후보 189주소의 운영 200·색인 허용·자기 canonical을 확인했다.

## 4. 남은 대기열

**공개 묶음(10-24~10-26 공개분) — Google만 남았다.** 네이버·Bing은 끝났다. Google은 `sinb` 영문부터 아래 차례로 잇는다(앞은 10-25 묶음 끝 `choi-yena`까지, 뒤는 10-24 묶음 `heejin`부터). DB에 공개 시각이 없어 이 목록이 유일한 근거다.

```text
sinb yerin yuju sowon umji eunha arin mimi yooa jiho hyojung seunghee
yubin-2 hyebin nayun jooe jane ahin yeonwoo nancy jiu handong dami gahyeon yoohyeon siyeon-2 sua-2 exy dayoung eunseo
dawon luda meng-meiqi cheng-xiao yeoreum bona wu-xuanyi seola yeonjung soobin-2 zhou-jieqiong choi-yoojung kim-doyeon kim-sejeong jung-chaeyeon kim-sohye jeon-somi lim-nayoung
kang-mina chungha kim-minju jo-yuri yabuki-nako kang-hyewon lee-chaeyeon kwon-eunbi choi-yena heejin haseul vivi choerry yeojin go-won jinsoul kim-lip nam-yujeong
minyoung eunji-2 yuna-3 ki-heehyun baek-yebin jueun kwon-chaewon eunice lee-soyul haein jinyea jung-soyeon solbin yulhee kim-yujeong sorn oh-seunghee elkie
jang-seungyeon jang-yeeun rachel yoon-chaekyung yang-yena lee-naeun lee-jinsol kim-chaewon-3 lee-jin ock-joohyun sung-yuri lee-hyori shim-eunjin kim-e-z yoon-eunhye lee-heejin kan-miyeon way
geummi soyul ellin choa zuny lee-sojung ashley-choi eunb rise seo-inyoung lee-jihyun ha-jooyeon park-semi park-jungah kim-eunjung yewon-2 yezi cao-lu
linzy jei hyemi lina stephanie sunday dana jung-ryeowon hwangbo lee-minkyung hwang-jungeum ayumi chae-rina kim-boa kim-bohyung park-narae park-sihyun yang-jiwon
```

그 뒤 Google 기존 재개 후보는 eric-rohmer·anne-bronte·moon-geun-young·alan-ritchson·im-soo-jung·kim-ok-vin·kim-tae-hee·shin-min-a(각 한영)다. 전갈정 한국어는 실존인물보다 먼저 신청하지 않는다.

**변경 묶음(후순위)** — 10-26 23:09:26 이후 공개 프로필이 바뀐 276명이다. Google 접수 0, 네이버 `son-woong-jung` 한영까지, Bing `ada-lovelace` 한영까지 접수했다. 그 뒤의 변경은 DB `updated_at`으로 다시 대조해 이 목록과 구분한다.

```text
bill-gates elon-musk kim-jong-un napoleon-bonaparte steve-jobs yuval-noah-harari warren-buffett ernest-hemingway albert-einstein yi-sun-sin frederick-the-great abraham-lincoln syngman-rhee lee-jae-yong sejong-the-great yi-hwang mao-zedong vladimir-lenin
joseph-stalin king-jeongjo john-stuart-mill marcus-aurelius john-von-neumann alan-turing son-woong-jung chung-ju-yung helen-keller john-milton genghis-khan daniel-pink richard-wagner bill-ackman reid-hoffman masayoshi-son denzel-washington matt-damon
adolf-hitler andrew-carnegie edmund-burke otto-von-bismarck igor-stravinsky charlie-munger tim-ferriss larry-page jamie-dimon han-feizi beyonce christopher-nolan scipio-africanus ada-lovelace friedrich-engels barack-obama shin-kyuk-ho johann-sebastian-bach
oprah-winfrey mary-wollstonecraft maria-sharapova carl-sagan kevin-spacey nassim-nicholas-taleb liv-tyler viggo-mortensen anthony-hopkins venerable-beopjeong lucy-liu esai-morales kevin-feige gottfried-wilhelm-leibniz rachel-mcadams ralph-fiennes rosamund-pike michael-b.-jordan
michael-fassbender bernhard-riemann wesley-snipes james-hetfield tony-jaa wu-zetian desiderius-erasmus ibn-sina omar-khayyam harun-al-rashid xuanzang chandragupta-maurya gustavus-adolphus qi-jiguang al-mamun queen-christina edgar-allan-poe huang-zongxi
peter-paul-rubens shangguan-wan-er oliver-cromwell heo-gyun kautilya origen aeschylus zengzi zixia zeng-guofan liang-qichao yongle-emperor yuan-shikai emperor-xiaowen-of-northern-wei emperor-huizong-of-song emperor-yang-of-sui ban-gu huang-tingjian
bang-si-hyuk novak-djokovic lewis-hamilton conor-mcgregor yi-mun-yol mikhail-bulgakov octavio-paz chung-ji-yong anna-akhmatova glenn-gould mikhail-sholokhov shengjia-zhao lee-chun-keun timothee-lacroix jiahui-yu jack-garabedian luo-fuli warren-mcculloch
jurgen-schmidhuber pavel-durov gaius-cassius-longinus seleucus-i-nicator jean-de-dieu-soult ishak-pasha zaganos-pasha milan-kovac frank-wang son-jae-il armin-papperger joseph-goebbels viktor-netyksho xu-huang chen-gong xiao-qiao lee-soo-man hamilcar-barca
king-goujian jennifer-doudna marquis-wen-of-wei wu-zixu tim-ellis king-zhuang-of-chu kim-ki-hoon edward-c-johnson-ii leonard-bleecker kang-ji-young lee-pace carlos-ghosn choi-hyun-woo lee-kuk-jong ricky-jay samuel joseph utae
myscellus soumaoro-kante gediminas virginia-hall count-of-st.-germain vladimir-peniakoff jean-bedel-bokassa josiah-harlan tomas-harris joseph-paris-duverney elkan-blout william-hall-walker benigne-dauvergne-de-saint-mars william-watts jack-humphreys william-norris jean-louis-blondeau bruce-perens
hans-wilhelm-koepcke lambert-meertens valentin-glushko frank-malina bram-moolenaar yukihiro-matsumoto aubrey-de-grey chris-sawyer viktor-orban roger-penrose lata-mangeshkar edi-rama david-schwimmer vjosa-osmani angela-bassett brian-de-palma calvin-harris rahul-gandhi
khadga-prasad-sharma-oli julia-louis-dreyfus hakainde-hichilema regina-king sonam-kapoor kamal-haasan eric-s.-raymond lawrence-wong thurgood-marshall hun-manet padma-lakshmi agnes-jaoui gaston-browne hakeem-jeffries kathleen-kennedy bebe-neuwirth adam-schiff robert-eggers
uday-chopra tanishaa david-deutsch bob-balaban gauri-khan mammootty arbaaz-khan miguel-de-icaza ta-nehisi-coates j.-edgar-hoover eliezer-yudkowsky hans-moravec anton-bukov denelle-dixon stani-kulechov mike-novogratz sophia-yang quedo
zvi-mowshowitz park-jeong-seok kim-cheol-ho choi-chang-yeong lee-tae-seong lee-boo-jin ryu-jin gi-dae-seung jo-sik lee-i-hwa han-ja-gyeong park-i-mun eom-jeong-sik kim-tae-gil shin-gyeong-jun jaegwon-kim kim-sang-bong heo-jun
park-chi-u baek-nak-cheong kim-du-bong yoo-hong-jun lee-su-jong kimoon-kim kim-gyu-won seo-pan-gil no-hee-park lee-u-ju han-mun-hui kim-jae-gwan stephen-fry kim-nakyoung park-sohyun gong-yubin sophia left-eye
ock-joohyun sophie-okonedo ha-ji-won go-min-si go-youn-jung forest-whitaker
```
