import type { ActivityRecord, AiExplorationDraft, ArchiveItem, ExamCode, ExplorationEdge, ExplorationNode, ExplorationRelation, ExplorationSession, GeneratedPracticeItem, KnowledgePoint, MistakeRecord, Note, Question, StudyCard, StudyCardReviewGrade, StudyCardSourceType, SubjectChapter } from '../types'
import { addDays } from './date'
import { chapterProgress } from './progress'

export const EXPLORATION_QUESTION_SET_ID = 'system-exploration-generated'

type NewRelation = Exclude<ExplorationRelation, 'deepen' | 'example' | 'compress' | 'mnemonic' | 'question'>

export function normalizeRelation(relation: ExplorationRelation): NewRelation {
  if (relation === 'deepen') return 'drilldown'
  if (relation === 'example') return 'diverge'
  if (relation === 'compress' || relation === 'mnemonic') return 'summarize'
  if (relation === 'question') return 'practice'
  return relation
}

export const relationLabels: Record<NewRelation, string> = {
  drilldown: '下钻',
  diverge: '发散',
  compare: '对比',
  summarize: '总结',
  practice: '练习',
  custom: '分支',
}

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function fallbackDraft(input: { prompt: string; title?: string; chapterTitle?: string }): AiExplorationDraft {
  const title = input.title?.trim() || input.prompt.trim().slice(0, 24) || '探索卡片'
  const base = input.prompt.trim() || '请围绕这个考点继续补充材料。'
  const chapterHint = input.chapterTitle ? `（关联章节：${input.chapterTitle}）` : ''
  return {
    title,
    content: `${base}${chapterHint}\n\n复习时先回答“它是什么、为什么重要、怎么考、容易和谁混淆”四个问题。`,
    keyPoints: ['核心概念', '常见考法', '易混辨析'],
    outline: ['定义与关键词', '经典理论或实验', '考试表达方式', '错题回看'],
    mnemonic: '定义—机制—例子—考法',
    reviewAdvice: '把这张卡片压缩成 3 句话，再用一道选择题检查是否真正理解。',
    confidence: 0.6,
  }
}

export function createStudyCard(input: {
  title: string
  content: string
  sourceType: StudyCardSourceType
  examCode: ExamCode
  customExamCode?: string
  subjectId?: string
  sourceId?: string
  chapterId?: string
  knowledgePointIds?: string[]
  tags?: string[]
  aiDraft?: AiExplorationDraft
  contextSummary?: string
  upstreamCardId?: string
  selectionSourceId?: string
  front?: string
  back?: string
  hint?: string
  keywords?: string[]
  confusingPoints?: string[]
  examTrap?: string
  mnemonic?: string
}): StudyCard {
  const now = new Date().toISOString()
  const title = input.title.trim() || '\u672a\u547d\u540d\u63a2\u7d22\u5361\u7247'
  const content = input.content.trim() || '\u8fd9\u5f20\u5361\u7247\u8fd8\u6ca1\u6709\u6b63\u6587\u3002'
  const keywords = input.keywords?.length ? input.keywords : input.aiDraft?.keyPoints?.slice(0, 5) ?? input.tags?.slice(0, 5) ?? []
  return {
    id: uid('card'),
    title,
    content,
    front: input.front?.trim() || `\u8bf7\u56de\u5fc6\uff1a${title}` ,
    back: input.back?.trim() || content,
    hint: input.hint?.trim() || keywords.slice(0, 2).join(' / '),
    keywords,
    confusingPoints: input.confusingPoints ?? [],
    examTrap: input.examTrap,
    mnemonic: input.mnemonic || input.aiDraft?.mnemonic,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    examCode: input.examCode,
    customExamCode: input.customExamCode,
    subjectId: input.subjectId,
    chapterId: input.chapterId,
    knowledgePointIds: input.knowledgePointIds ?? [],
    tags: input.tags ?? [],
    status: 'new',
    reviewCount: 0,
    nextReviewDate: now.slice(0, 10),
    aiDraft: input.aiDraft,
    contextSummary: input.contextSummary,
    upstreamCardId: input.upstreamCardId,
    selectionSourceId: input.selectionSourceId,
    createdAt: now,
    updatedAt: now,
  }
}

export function normalizeStudyCard(card: StudyCard): StudyCard {
  const keywords = card.keywords?.length ? card.keywords : card.aiDraft?.keyPoints?.slice(0, 5) ?? card.tags.slice(0, 5)
  return {
    ...card,
    front: card.front?.trim() || `\u8bf7\u56de\u5fc6\uff1a${card.title}`,
    back: card.back?.trim() || card.content,
    hint: card.hint?.trim() || keywords.slice(0, 2).join(' / '),
    keywords,
    confusingPoints: card.confusingPoints ?? [],
    mnemonic: card.mnemonic || card.aiDraft?.mnemonic,
    reviewCount: card.reviewCount ?? 0,
    nextReviewDate: card.nextReviewDate || card.createdAt.slice(0, 10),
  }
}

export const STUDY_CARD_REVIEW_INTERVALS = [1, 3, 7, 14] as const

export function reviewStudyCard(card: StudyCard, grade: StudyCardReviewGrade, date: string, timestamp = new Date().toISOString()): StudyCard {
  const base = normalizeStudyCard(card)
  const reviewCount = (base.reviewCount ?? 0) + 1
  if (grade === 'again') {
    return { ...base, status: 'weak', reviewCount, lastReviewedAt: timestamp, nextReviewDate: addDays(date, 1), updatedAt: timestamp }
  }
  const stage = Math.min(reviewCount - 1, STUDY_CARD_REVIEW_INTERVALS.length - 1)
  const interval = grade === 'hard' ? Math.max(1, Math.min(3, STUDY_CARD_REVIEW_INTERVALS[stage])) : STUDY_CARD_REVIEW_INTERVALS[stage]
  return { ...base, status: grade === 'good' && reviewCount >= 3 ? 'mastered' : 'exploring', reviewCount, lastReviewedAt: timestamp, nextReviewDate: addDays(date, interval), updatedAt: timestamp }
}

export function createSession(card: StudyCard): { session: ExplorationSession; node: ExplorationNode } {
  const now = new Date().toISOString()
  const session: ExplorationSession = {
    id: uid('explore'),
    title: card.title,
    originType: card.sourceType,
    originId: card.sourceId,
    examCode: card.examCode,
    chapterId: card.chapterId,
    createdAt: now,
    updatedAt: now,
  }
  return { session, node: { id: uid('node'), sessionId: session.id, cardId: card.id, title: card.title, createdAt: now } }
}

export function branchCard(parent: StudyCard, mode: ExplorationEdge['relation']): StudyCard {
  const relation = normalizeRelation(mode)
  const prompts: Record<NewRelation, string> = {
    drilldown: '下钻：深入解释本概念',
    diverge: '发散：关联相邻知识点',
    compare: '对比：易混概念辨析',
    summarize: '总结：压缩为考点、口诀、答题模板',
    practice: '练习：生成题目与错题复盘',
    custom: '继续探索',
  }
  const draft = fallbackDraft({ prompt: `${prompts[relation]}：${parent.title}\n${parent.content}`, title: `${parent.title} · ${relationLabels[relation]}` })
  return createStudyCard({
    title: draft.title,
    content: draft.content,
    sourceType: 'ai',
    sourceId: parent.id,
    examCode: parent.examCode,
    customExamCode: parent.customExamCode,
    subjectId: parent.subjectId,
    chapterId: parent.chapterId,
    knowledgePointIds: parent.knowledgePointIds,
    tags: Array.from(new Set([...parent.tags, relationLabels[relation]])),
    aiDraft: draft,
    upstreamCardId: parent.id,
    contextSummary: `${relationLabels[relation]}自：${parent.title}`,
  })
}

export function createEdge(sessionId: string, fromNodeId: string, toNode: ExplorationNode, relation: ExplorationEdge['relation']): ExplorationEdge {
  const normalized = normalizeRelation(relation)
  return { id: uid('edge'), sessionId, fromNodeId, toNodeId: toNode.id, relation: normalized, label: relationLabels[normalized], createdAt: new Date().toISOString() }
}

export function cardToNote(card: StudyCard): Note {
  const now = new Date().toISOString()
  return {
    id: uid('note-from-card'),
    title: card.title,
    examCode: card.examCode,
    customExamCode: card.customExamCode,
    subjectId: card.subjectId,
    chapterId: card.chapterId,
    knowledgePointIds: card.knowledgePointIds,
    tags: Array.from(new Set([...card.tags, '探索卡片'])),
    blocks: [
      { id: uid('block'), type: 'heading', content: card.title, level: 1, studyCardId: card.id },
      { id: uid('block'), type: 'paragraph', content: card.content, studyCardId: card.id },
      ...(card.aiDraft?.reviewAdvice ? [{ id: uid('block'), type: 'quote' as const, content: `复习建议：${card.aiDraft.reviewAdvice}`, studyCardId: card.id }] : []),
    ],
    outline: card.aiDraft ? { title: card.aiDraft.title, items: card.aiDraft.outline } : undefined,
    sourceLinks: [],
    syncStatus: 'local',
    reviewStatus: 'new',
    createdAt: now,
    updatedAt: now,
  }
}

export function generatedQuestionFromCard(card: StudyCard): Question {
  const generated: GeneratedPracticeItem = {
    stem: `关于“${card.title}”，下列哪一项最符合考点理解？`,
    options: ['只需记忆关键词即可', '需要把定义、机制和典型考法联系起来', '只适合主观题，不会出选择题', '与错题复盘没有关系'],
    answer: 1,
    explanation: card.aiDraft?.reviewAdvice || `围绕 ${card.title} 复习时，应把概念、机制、例子和考法连在一起。`,
    difficulty: '基础',
    frequency: '常考',
  }
  return {
    id: `explore-q-${card.id}`,
    subjectId: card.subjectId,
    chapterId: card.chapterId || 'intro',
    knowledgePointId: card.knowledgePointIds[0] || `explore-kp-${card.id}`,
    type: 'single',
    stem: generated.stem,
    options: generated.options,
    answer: generated.answer,
    explanation: generated.explanation,
    tags: Array.from(new Set([...card.tags, card.title, '探索生成'])).slice(0, 6),
    difficulty: generated.difficulty,
    frequency: generated.frequency,
    sourceType: '用户录入',
    questionSetId: EXPLORATION_QUESTION_SET_ID,
    generatedFromCardId: card.id,
    practiceReady: true,
  }
}

export function exploreActivity(card: StudyCard, date: string): Omit<ActivityRecord, 'id' | 'timestamp'> {
  return { date, type: 'explore', minutes: 10, chapterId: card.chapterId, cardId: card.id }
}

export function cardStatusForChapter(chapterId: string, cards: StudyCard[], mistakes: MistakeRecord[], points: KnowledgePoint[], questions: Question[]) {
  const chapterCards = cards.filter((card) => card.chapterId === chapterId)
  const chapterMistakes = mistakes.filter((mistake) => questions.some((question) => question.id === mistake.questionId && question.chapterId === chapterId && mistake.status !== 'mastered'))
  const pointCount = points.filter((point) => point.chapterId === chapterId).length
  return { cardCount: chapterCards.length, mistakeCount: chapterMistakes.length, pointCount }
}

export function buildMindscape(chapters: SubjectChapter[], points: KnowledgePoint[], questions: Question[], cards: StudyCard[], mistakes: MistakeRecord[], progressState: Parameters<typeof chapterProgress>[0]) {
  return chapters.map((chapter) => {
    const progress = chapterProgress(progressState, chapter.id, points, questions)
    const meta = cardStatusForChapter(chapter.id, cards, mistakes, points, questions)
    const status = meta.mistakeCount > 0 ? '有错题' : progress >= 80 ? '已掌握' : meta.cardCount > 0 ? '探索中' : '未探索'
    return { chapter, progress, status, cards: cards.filter((card) => card.chapterId === chapter.id), meta }
  })
}

export function filterCards(cards: StudyCard[], search: string, chapterId: string, examCode: ExamCode | 'all') {
  const keyword = search.trim().toLowerCase()
  return cards.filter((card) => {
    const matchSearch = !keyword || `${card.title} ${card.content} ${card.tags.join(' ')}`.toLowerCase().includes(keyword)
    const matchChapter = !chapterId || card.chapterId === chapterId
    const matchExam = examCode === 'all' || card.examCode === examCode
    return matchSearch && matchChapter && matchExam
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function cardFromArchive(item: ArchiveItem, examCode: ExamCode, chapterId?: string) {
  return createStudyCard({
    title: item.name,
    content: `资料来源：${item.folder || '未分类'}。标签：${item.tags.join('、') || '暂无'}。建议先提取核心概念，再生成背诵提纲。`,
    sourceType: 'archive',
    sourceId: item.id,
    examCode,
    subjectId: item.subjectId,
    chapterId: chapterId || item.chapterId,
    tags: Array.from(new Set([...item.tags, '资料探索'])),
  })
}
