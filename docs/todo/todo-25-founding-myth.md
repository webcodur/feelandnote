# 신화 인물 공개와 집단 초상

건국신화·서사 세력에서 빠졌던 인물 128명은 이름·소개·헤드라인·인물 안내·직군·연도·초상·그룹 배정을 갖춰 비공개로 등록했다. 일본 신화 장면에 나오는 여덟 명은 가상독백까지 갖췄고 야가미히메만 초상이 없다. 현재 상태는 DB에서 `celeb_reality`가 `FICTION`·`BOTH`이고 `publication_status='inactive'`인 신화 세력 배정 인물로 조회한다.

## 남은 일

- [ ] **공개.** 사용자가 공개를 정하면 [공개 요건](../project/celeb/celeb-00-02-active-requirements.md)의 빈칸(대표사진·등장 작품)을 채우고 [공개 상태](../project/celeb/celeb-00-05-publication.md) 절차로 전환한다.
- [ ] **집단 계정 초상.** 구간(`the-nine-gan`)·다섯 가야의 시조 형제(`the-five-gaya-founder-brothers`)·벽랑국 세 공주(`three-princesses-of-byeollang`)의 아바타가 한 사람 얼굴이다. 여럿이 함께 있는 그림으로 바꾼다. 이미지 생성이 필요하다.

이제건·덕주는 《고려세계》에서 보육의 형과 아내로 이름만 나오고 따로 전하는 이야기가 없어 별도 계정을 두지 않는다.

인물 등록·정보는 [셀럽 파이프라인](../project/celeb/celeb-00-01-pipeline.md), 작품 관계는 [인물 도서](../project/celeb/celeb-02-05-figure-books.md), 초상은 [아바타](../project/celeb/celeb-08-01-avatar.md), 공개 화면은 [탐색](../project/service/service-01-01-explore-home.md)이 쥔다.
