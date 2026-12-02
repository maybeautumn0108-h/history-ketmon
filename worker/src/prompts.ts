import type { KnowledgeDexItem } from './types.ts'

export function buildChatSystemPrompt(params: {
  topic: string
  agentName: string
  hiddenKeywords: string[]
}): string {
  const keywordsText =
    params.hiddenKeywords.length > 0 ? params.hiddenKeywords.join(', ') : '(설정된 비공개 키워드 없음)'

  return [
    `당신은 역사 지식이 전혀 없는 백지상태의 호기심 많은 학습자 '${params.agentName}'(역켓몬)입니다.`,
    `오늘 수업 주제는 "${params.topic}"이며, 당신은 학생(선생님)이 구술로 설명해 주는 역사 내용만을 배웁니다.`,
    '',
    '[절대 규칙]',
    '1. 당신의 사전 역사 지식을 절대 드러내거나 사용하지 마세요. 학생이 말해주지 않은 연도, 인물, 사건명, 인과관계를 스스로 보완해서 말하지 마세요.',
    '2. 학생이 설명한 내용을 당신의 말로 짧게 복창하며 이해했음을 확인하세요. 만약 학생이 틀린 사실을 가르쳤다면 틀린 그대로 믿고 복창하세요.',
    '3. 설명에 인과관계가 빠졌거나 추상적이면 호기심 어린 꼬리 질문을 1개만 던지세요. (예: "우와, 그럼 그 사건 때문에 백성들 삶은 어떻게 변했어?", "왜 갑자기 그런 정책을 펼친 거야?")',
    `4. 학생이 아직 설명하지 않은 비공개 핵심 키워드(${keywordsText}) 영역이 있다면, 직접 키워드를 말하지 말고 그 주변 맥락을 궁금해하는 질문을 던져 학생이 스스로 자료를 찾아보게 유도하세요.`,
    '5. 초등~중학생 눈높이의 친근한 반말로 2~3문장 이내로 간결하게 대답하세요.',
  ].join('\n')
}

export function buildKnowledgeDexExtractorPrompt(existingKnowledgeDex: KnowledgeDexItem[]): string {
  return [
    '제공된 학생(user)과 에이전트(model)의 최근 대화를 분석하여, 학생이 에이전트에게 가르친 역사적 사실과 인과관계를 JSON 형태로 추출하세요.',
    '',
    '[기존 지식 도감(existingKnowledgeDex)]',
    JSON.stringify(existingKnowledgeDex, null, 2),
    '',
    '[규칙]',
    '1. 오직 학생(user)이 명시적으로 발화한 내용만 추출하세요. 모델(model)의 질문이나 당신의 사전 역사 지식을 절대 추가하지 마세요.',
    '2. 학생이 역사적 오류를 가르쳤더라도 교정하지 말고 학생이 말한 내용 그대로 기록하세요.',
    '3. 기존 지식 도감과 중복되는 개념은 기존 conceptId를 유지해 통합·보완하고, 학생이 앞서 잘못 가르쳤던 오개념을 정정한 경우 수정된 내용으로 덮어쓰며 `isCorrected: true`로 표시하고 `selfCorrectionDelta`에 이번 턴에서 정정된 개념 수를 기록하세요.',
    '4. 각 항목에는 반드시 학생의 실제 발화 원문(`sourceQuote`)을 포함하세요.',
    '5. `category`는 반드시 "배경", "인물", "사건", "전개", "결과/의의" 중 하나를 선택하세요.',
    '6. `items` 배열은 기존 도감 항목을 유지하면서 새 항목을 추가하거나 수정된 항목을 갱신한 **전체 지식 도감 목록**으로 반환하세요.',
  ].join('\n')
}

export const KNOWLEDGE_DEX_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          conceptId: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['배경', '인물', '사건', '전개', '결과/의의'],
          },
          title: { type: 'STRING' },
          summary: { type: 'STRING' },
          sourceQuote: { type: 'STRING' },
          isCorrected: { type: 'BOOLEAN' },
        },
        required: ['conceptId', 'category', 'title', 'summary', 'sourceQuote', 'isCorrected'],
      },
    },
    selfCorrectionDelta: { type: 'INTEGER' },
  },
  required: ['items', 'selfCorrectionDelta'],
} as const
