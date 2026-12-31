# feelandnote (필앤노트)

**역사·현대 인물의 책·영화·음악·게임 감상 아카이브**  
*A cultural archive of books, films, music & games experienced by historical and contemporary figures.*

**[feelandnote.com](https://feelandnote.com)** · 한국어 / English

---

## 서비스 소개

필앤노트(feelandnote)는 역사적 인물과 현대 인사가 읽고, 보고, 듣고, 즐긴 작품과 감상 기록을 모은 문화 아카이브입니다.

- **인물 기반 큐레이션**: 각 인물이 실제로 접한 작품과 감상 배경, 직접 집필한 저서, 다른 작품 속에 등장하거나 주제로 다뤄진 작품까지 관계 단위로 탐색합니다.
- **개인 기록관**: 책·영화·음악·게임 소비 기록을 한곳에 쌓고 분류합니다.
- **다국어 지원**: 한국어(`ko`)와 영어(`en`) 두 언어로 서비스합니다.
- **탐험과 미니게임**: 아카이브 데이터를 바탕으로 인물·작품 관계 탐색과 웹 미니게임을 제공합니다.

---

## 모노레포 구조

pnpm 워크스페이스로 웹 서비스, 관리 도구, 미디어 제작 파이프라인, 공용 패키지를 함께 관리합니다.

| 경로 | 역할 |
|---|---|
| `sw/web` | 사용자용 웹 서비스 (Next.js App Router, `ko` / `en`) |
| `sw/web-bo` | 인물·콘텐츠 데이터 관리 백오피스 |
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

## 로컬 실행

Node.js와 pnpm이 필요하며, 각 앱의 `.env` 설정을 먼저 준비해야 합니다.

```bash
pnpm install

pnpm dev:web      # 사용자 웹 (http://localhost:3000)
pnpm dev:bo       # 관리 백오피스 (http://localhost:3001)
pnpm dev:remotion # 영상 제작 Studio (http://localhost:3002)
pnpm dev:lab      # 실험실 (http://localhost:3004)
pnpm dev:audio-bo # 오디오 작업실 (http://localhost:3005)
```

---

## 문서

- [AGENTS.md](./AGENTS.md) — 저장소 실행 계약 및 공통 규칙
- [docs/README.md](./docs/README.md) — 영역별 규격·운영 문서 허브
