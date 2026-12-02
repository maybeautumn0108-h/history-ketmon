# 역켓몬 (Yeokketmon)

백지상태의 AI 에이전트(‘역켓몬’)에게 학생이 **구술(음성 대화)**로 역사 지식을 가르치고, 최종 **골든벨 대결**에서 학습한 지식 도감(`knowledge_dex`)만을 근거로 경쟁하는 에듀테크 웹 애플리케이션입니다.

## 현재 진행 상태 (Phase 1)
- [x] Vite + React + TypeScript + Tailwind CSS 기반 프로젝트 초기화
- [x] 학생용 입장 플로우 (6자리 방 코드, 학생 이름, 역켓몬 이름)
- [x] 좌측 학습 영역: 역켓몬 상태 아바타(성장 단계/HP), 구술 대화창, 무전기식 Push-to-Talk 음성 입력(Web Speech API STT), 전사 결과 수정 후 전송, 에이전트 음성 재생(TTS)
- [x] 우측 지식 도감(`Knowledge Dex`) 패널: 카테고리별 개념 카드, 원문 근거(`sourceQuote`) 펼치기, 오개념 자가 수정 배지
- [x] Phase 2 연동 전 단독 테스트용 로컬 Mock 어댑터 (3턴 주기 도감 카드 추출 시뮬레이션)

## 로컬 실행
```bash
npm install
npm run dev
```

## 빌드 및 타입 검사
```bash
npm run typecheck
npm run build
```

## 환경 변수
`.env.example`을 참고하여 `.env.local`(프론트엔드) 및 `.env`(CLI) 파일을 생성하세요. 모든 `.env*` 파일(`.env.example` 제외)은 `.gitignore`에 등록되어 Git에 커밋되지 않습니다.

## 로드맵
- **Phase 1:** 프로젝트 초기화 및 학생용 음성 UI / 지식 도감 구축 *(완료)*
- **Phase 2:** Supabase DB/RLS/Realtime 구축 및 Cloudflare Workers `/api/chat` 연동
- **Phase 3:** 교사용 대시보드 및 6자리 방 코드 실시간 동기화
- **Phase 4:** 골든벨 병렬 평가(`/api/golden-bell/evaluate`), 전광판·긴급 보충 모드 및 Cloudflare Pages 배포
