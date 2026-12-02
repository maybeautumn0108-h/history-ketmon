# 역켓몬 (Yeokketmon)

백지상태의 AI 에이전트(‘역켓몬’)에게 학생이 **구술(음성 대화)**로 역사 지식을 가르치고, 최종 **골든벨 대결**에서 학습한 지식 도감(`knowledge_dex`)만을 근거로 경쟁하는 에듀테크 웹 애플리케이션입니다.

## 현재 진행 상태 (Phase 1 ~ Phase 4 전체 완료)
- [x] **Phase 1:** Vite + React + TypeScript + Tailwind CSS 기반 학생용 Push-to-Talk 음성(STT/TTS) UI 및 실시간 지식 도감 패널
- [x] **Phase 2:** Supabase 스키마/RLS/Realtime SQL 마이그레이션, Cloudflare Workers API(`/api/rooms/join`, `/api/chat`, `/api/dex/flush`), 3턴 주기 `ctx.waitUntil` 지식 도감 추출기, 프론트엔드 Supabase 익명 인증 + Realtime 실시간 연동
- [x] **Phase 3:** 교사용 대시보드(`/teacher`), Supabase 이메일 인증, 수업 방 개설(6자리 코드·비공개 키워드 관리), Supabase Realtime 기반 학급 실시간 모니터링 현황판 및 학생 도감·구술 로그 상세 열람
- [x] **Phase 4:** 골든벨 병렬 평가 엔진(`/api/golden-bell/evaluate`, Strict RAG Solver + Rubric Grader 분리), 실시간 전광판 HP 차감·교사 최종 승인/보정, 1분 긴급 구술 보충 타임 실시간 타이머, 오답 역추적("결정적 한 컷" `evidence_quote`) 모달 및 Cloudflare Pages Function 동일 출처 배포

## 배포 주소
- **웹 앱 (Cloudflare Pages):** https://history-ketmon.pages.dev (교사 대시보드: `/teacher`)
- **API (Cloudflare Workers):** https://yeokketmon-api.maybeautumn0108.workers.dev

## 디렉토리 구조
- `src/` — React + Tailwind 프론트엔드 (Cloudflare Pages 배포 대상)
- `worker/` — Cloudflare Workers API 프록시 (Gemini API 키 보호 및 Supabase 연동)
- `supabase/migrations/` — PostgreSQL 테이블, 인덱스, RLS 정책, Realtime 설정 SQL
- `supabase/seed.sql` — 테스트용 샘플 수업 방(`HIST01`) 시드 SQL

## Phase 2 연동 및 실행 방법

### 1. Supabase 프로젝트 세팅 (별도 계정 프로젝트 가능)
1. 연동할 Supabase 계정의 프로젝트 대시보드 → **Authentication → Providers**에서 **Anonymous Sign-Ins** 활성화
2. **SQL Editor**에서 아래 순서로 실행 (또는 이 프로젝트 전용 `SUPABASE_ACCESS_TOKEN`으로 CLI `supabase db push`):
   - `supabase/migrations/20261202000001_initial_schema.sql`
   - `supabase/seed.sql` (샘플 방 코드 `HIST01` 생성)

### 2. Cloudflare Workers 로컬 실행 (`worker/`)
```powershell
cd worker
Copy-Item .dev.vars.example .dev.vars
# .dev.vars에 GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 입력
npm.cmd install
npm.cmd run dev
```
프로덕션 배포 전 시크릿 등록:
```powershell
cd worker
npx.cmd wrangler secret put GEMINI_API_KEY
npx.cmd wrangler secret put SUPABASE_URL
npx.cmd wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npm.cmd run deploy
```

### 3. 프론트엔드 실행 (루트)
```powershell
Copy-Item .env.example .env.local
# .env.local에 VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_API_BASE_URL(예: http://localhost:8787) 입력
npm.cmd install
npm.cmd run dev
```
*(참고: `.env.local`이 비어 있으면 자동으로 로컬 체험 Mock 모드로 동작합니다.)*

## 검증 명령어
```powershell
# 프론트엔드
npm.cmd run typecheck
npm.cmd run build

# Workers
cd worker
npm.cmd run typecheck
npm.cmd run test
```

## 완료 요약
Phase 1 ~ Phase 4 전 기능이 구현·검증되어 Cloudflare Workers & Pages에 배포되었습니다.
