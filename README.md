<div align="center">

# feelandnote (필앤노트)

**한 줄의 기록, 천 년의 울림**  
역사적 인물과 현대 인사가 읽고·보고·듣고·즐긴 작품과 감상 기록을 모은 문화 아카이브입니다.  
*A cultural archive of books, films, music, and games experienced by historical and contemporary figures.*

**[▶ feelandnote.com 바로가기](https://feelandnote.com)** · **[English](https://feelandnote.com/en)** · **[YouTube (@필앤노트)](https://www.youtube.com/@%ED%95%84%EC%95%A4%EB%85%B8%ED%8A%B8)**

<br />

<img src=".github/assets/readme-home.webp" alt="필앤노트(feelandnote) 메인 화면" width="100%" />

</div>

---

## 필앤노트에서 할 수 있는 일

### 1. 인물 아카이브 탐색
역사적 인물부터 현대 인사까지 **10,000명 이상의 인물**과 **77,000건 이상의 감상 기록**을 시대·직군·국적·작품 유형별로 찾습니다. 인물마다 한 줄 정의와 초상화를 정리해, 관심 있는 인물에서 출발해 작품으로 넓혀 갈 수 있습니다.

<img src=".github/assets/readme-explore.webp" alt="필앤노트 인물 탐색 목록" width="100%" />

### 2. 인물의 서재와 감상 배경
인물 상세 페이지에서 기본 소개와 음성 안내, 직접 감상한 책·영화·음악·게임 목록을 한 흐름으로 봅니다. 각 작품에는 출처를 확인한 감상 배경을 함께 실었고, 인물이 직접 집필한 저서·등장 작품·주제 작품·인물 간 관계까지 이어서 탐색할 수 있습니다.

<p align="center">
  <img src=".github/assets/readme-celeb.webp" alt="인물 상세 프로필 화면" width="49%" />
  <img src=".github/assets/readme-books.webp" alt="인물 책장과 감상 배경 화면" width="49%" />
</p>

### 3. 개인 기록관과 쉼터 미니게임
- **기록관**: 본인이 읽고 보고 듣고 즐긴 책·영화·음악·게임을 기록하고 분류합니다.
- **쉼터**: 인물 탄생 순서를 맞추는 연대기 게임(**여명**), 단서를 따라 인물을 추리하는 **미궁**, **패권**, **기억** 등 아카이브 데이터를 활용한 웹 미니게임을 바로 즐길 수 있습니다.
- **한국어·영어 지원**: [한국어](https://feelandnote.com)와 [영어](https://feelandnote.com/en) 두 언어로 인터페이스와 콘텐츠를 제공합니다.

---

## 서비스와 제작 파이프라인

이 저장소는 실제 운영 중인 **[feelandnote.com](https://feelandnote.com)** 의 공개 소스 저장소입니다. 사용자 웹과 관리 백오피스, 영상·음성 제작 도구를 하나의 pnpm 워크스페이스에서 함께 운영합니다.

```mermaid
flowchart LR
  subgraph Workspace["pnpm Monorepo"]
    Web["sw/web · 사용자 웹 (Next.js 16)"]
    BO["sw/web-bo · 콘텐츠 관리 백오피스"]
    Media["sw/remotion · sw/audio-bo · sw/lab"]
    Pkg["packages/* · 공용 DB·검색·AI 패키지"]
  end

  Web --> Pkg
  BO --> Pkg
  Media --> Pkg

  Pkg --> DB["Supabase (PostgreSQL / Auth)"]
  Pkg --> R2["Cloudflare R2 & CDN"]
  Web --> Hosting["Oracle Cloud (Linux ARM64)"]
```

| 경로 | 역할 |
|---|---|
| `sw/web` | 사용자용 웹 서비스 (`ko` / `en`, Next.js App Router) |
| `sw/web-bo` | 인물·작품·감상 데이터 관리 백오피스 |
| `sw/remotion` | 인물·작품 소개 영상 제작 파이프라인 (Remotion) |
| `sw/audio-bo` | 로컬 음원 추출·받아쓰기·화자 학습·음성 합성 작업실 |
| `sw/lab` | 2D·3D·게임 인터랙션 실험실 |
| `sw/android` | Android TWA 앱 셸 |
| `packages/*` | 공용 패키지 (`db`, `shared`, `content-search`, `ai-services`, `auth-server`, `influence-constants`) |

---

## 기술 스택

- **Web**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `next-intl`
- **Visualization & Motion**: Framer Motion, Three.js, D3, AntV G6, Recharts
- **Data & Infra**: Supabase (PostgreSQL / Auth), Cloudflare R2 & CDN, Oracle Cloud (Standalone Linux ARM64)
- **Workspace**: pnpm Workspaces

---

## 로컬 실행 및 문서

실제 운영 DB·스토리지·외부 API 키에 연결되는 라이브 서비스 저장소이므로, 로컬에서 띄우려면 각 앱의 `.env` 설정이 필요합니다.

<details>
<summary>로컬 개발 명령 보기</summary>

```bash
pnpm install

pnpm dev:web      # 사용자 웹 (http://localhost:3000)
pnpm dev:bo       # 관리 백오피스 (http://localhost:3001)
pnpm dev:remotion # 영상 제작 Studio (http://localhost:3002)
pnpm dev:lab      # 실험실 (http://localhost:3004)
pnpm dev:audio-bo # 오디오 작업실 (http://localhost:3005)
```

</details>

- [AGENTS.md](./AGENTS.md) — 저장소 실행 계약 및 공통 규칙
- [docs/README.md](./docs/README.md) — 영역별 규격·운영 문서 허브

---

<sub>이 저장소는 feelandnote.com의 소스 열람 목적 공개 저장소입니다. 별도 라이선스가 명시되지 않은 코드, 브랜드, 데이터, 콘텐츠의 무단 복제 및 상업적 재배포는 허용하지 않습니다.</sub>
