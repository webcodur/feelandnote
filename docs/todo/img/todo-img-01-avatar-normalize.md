# 아바타 정규화 미결분

아바타 정규화 뒤 남은 눈 검수 목록이다. 규격은 [`celeb-08-01-avatar.md`](../../project/celeb/celeb-08-01-avatar.md) 「정규화」, 명령은 [`celeb-avatar-reframe`](../../../.agents/skills/celeb-avatar-reframe/SKILL.md) 스킬을 따른다. 이 덩어리가 끝나면 이 문서를 지우고 색인 행을 뺀다.

정규화는 별도 과제가 아니다. `celeb-avatar-register` 「등록의 마지막 단계」에서 등록·교체 배치마다 실행한다. 남은 것은 아래 누끼 검토 하나다.

## 1. 누끼 검토 후보 91명

현재 R2본의 불투명 픽셀이 프레임 가장자리에 닿는(`opaque_edge`) 인물이다. 머리카락·날개가 가장자리에 닿는 정상 컷이 섞여 있어 기계가 확정하지 못했다. 한 명씩 열어 누끼가 덜 된 것만 다시 누끼·재등록한다.

판정은 `nobg-backfill.ts`의 `analyzeAlpha`·`classify`와 같은 기준이다(읽기 전용).

명단:

`bartholomew-roberts` `bastet` `bayezid-ii` `black-bear-demon` `bob-marley` `cao-pi` `celine-dion` `ching-shih` `chloe-grace-moretz` `choi-hyun-woo` `christine-de-pizan` `clovis-i` `da-qiao` `dahyun` `demi-moore` `denise-richards` `diana-ross` `dolly-parton` `draupadi` `elizabeth-i` `emperor-yang-of-sui` `empress-elisabeth` `empress-myeongseong` `enheduanna` `eulji-mundeok` `evelyn-glennie` `frederick-the-great` `gaia` `germaine-de-stael` `gloria-estefan` `gottfried-wilhelm-leibniz` `guinevere` `guo-si` `han-xin` `hatshepsut` `hel` `hildegard-of-bingen` `huang-gai` `huang-zhong` `huening-kai` `hwang-jini` `hyuna` `izanami` `jade-emperor` `jalal-ad-din-muhammad-rumi` `jamukha` `jiang-wei` `jodie-foster` `josephine-de-beauharnais` `katy-perry` `lady-gan` `lady-zhurong` `li-mu` `liao-hua` `lorenzo-de-medici` `louis-xiv` `ma-chao` `ma-dai` `ma-teng` `mandodari` `marie-antoinette` `medea` `meng-huo` `michael-jackson` `murasaki-shikibu` `nemean-lion` `penelope-cruz` `peter-the-great` `ptolemy-i` `qi-jiguang` `rabia-al-adawiyya` `ramesses-ii` `richard-i` `scipio-africanus` `sinfjotli` `taishi-ci` `theodora` `toussaint-louverture` `uma-thurman` `ungnyeo` `wu-zetian` `xu-chu` `yeji` `ying-bu` `yue-fei` `yue-jin` `zenobia` `zhang-fei` `zhang-he` `zhang-liao` `zhao-yun`

## 2. 대상 밖 — 손대지 않는다

짐승·용·괴물·가면·베일·집단 로고, 얼굴을 감춘 인물 23명은 눈·턱 규격의 대상이 아니다. 감사에 남더라도 정상이다.

`fafnir` `fenrir` `apep` `argos` `cerberus` `polyphemus` `jatayu` `sobek` `jormungandr` `khnum` `lernaean-hydra` `maricha` `talos` `white-dragon-horse` `yamata-no-orochi` `ymir` `daft-punk` `satoshi-nakamoto` `tiger-korea` `muhammad` `viktor-netyksho` `jang-in-pyo` `clowwindy`
