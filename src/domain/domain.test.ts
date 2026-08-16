import { describe, expect, it } from 'vitest'
import { chapters, knowledgePoints, questions } from '../content'
import { emptyState, importState } from '../storage'
import type { StorageState } from '../types'
import { buildAgentContext, createAgentActionDraft, detectAgentIntent, fallbackAgentReply, applyAgentActionDraft, primaryAgentAction } from './agent'
import { nextBestActions } from './agentNextAction'
import { executableAgentTools, validateAgentDraft } from './agentToolRegistry'
import { canTransitionAgentRun, reconcileAgentRunDrafts, transitionAgentRun } from './agentRunState'
import { buildToolMutationPlan } from './toolMutation'
import { scanTextIntegrity } from './textIntegrity'
import { addDays } from './date'
import { applyClassificationPatch, collectPendingClassifications, patchQuestion, subjectPlanCoverage } from './classification'
import { defaultExamCode, trackLabel } from './exam'
import { branchCard, buildMindscape, cardToNote, createEdge, createSession, createStudyCard, generatedQuestionFromCard, normalizeRelation, relationLabels } from './explore'
import { isPracticeReady, normalizeCaptureAnalysis, pendingCaptureAnalysis } from './capture'
import { applyAiDraft, createAiJob, discardAiDraft, filterNotes, markNoteReviewed, noteToMarkdown, retryAiJob } from './notes'
import { generatePlan } from './planner'
import { createReciteItem, createSelectionDraft, markReciteReviewed, reciteStats } from './recite'
import { applyReview, createMistake, isDue } from './review'
import { GENERAL_SUBJECT_ID, PENDING_SUBJECT_ID, subjectsForExam, subjectForChapter, subjectImpact, subjectTemplates } from './subjects'
import { annotateTerms, buildTermEntries, createSelectionSource } from './terms'
import type { Note, NoteAiDraft } from '../types'

const today = '2026-07-24'
const configured = (): StorageState => ({
  ...structuredClone(emptyState),
  settings: { examDate: '2026-12-20', dailyMinutes: 90, candidateName: '测试同学', programType: '学硕', examCode: '312', slots: { morning: 30, afternoon: 30, evening: 30 }, updatedAt: '2026-07-24T00:00:00.000Z' },
})

describe('date helpers', () => {
  it('adds calendar days without UTC drift', () => {
    expect(addDays('2026-07-24', 1)).toBe('2026-07-25')
    expect(addDays('2026-07-24', -1)).toBe('2026-07-23')
  })
})

describe('exam track helpers and migration', () => {
  it('maps academic and professional tracks to 312 and 347 by default', () => {
    expect(defaultExamCode('学硕')).toBe('312')
    expect(defaultExamCode('专硕')).toBe('347')
    expect(trackLabel('专硕', '347')).toBe('专硕 · 347')
  })

  it('imports v3 backups as v5 with exam codes and subject plans', () => {
    const v3 = {
      schemaVersion: 3,
      settings: { examDate: '2026-12-20', dailyMinutes: 90, candidateName: '测试同学', programType: '专硕', slots: { morning: 30, afternoon: 30, evening: 30 }, updatedAt: '2026-07-24T00:00:00.000Z' },
      institutions: [{ id: 'school-1', name: '目标院校', programType: '学硕', isPrimary: true, books: [] }],
      plans: {},
      knowledgeProgress: {},
      answers: [],
      mistakes: [],
      activities: [],
      checkIns: [],
    }
    const migrated = importState(JSON.stringify(v3))
    expect(migrated.schemaVersion).toBe(5)
    expect(migrated.settings?.examCode).toBe('347')
    expect(migrated.institutions[0].examCode).toBe('312')
    expect(migrated.subjects.some((subject) => subject.id === GENERAL_SUBJECT_ID)).toBe(true)
    expect(migrated.subjectPlans.some((plan) => plan.examCode === '347')).toBe(true)
  })

  it('provides editable 312 and 347 recommended subject templates', () => {
    expect(subjectTemplates.find((template) => template.examCode === '312')?.subjectIds).toEqual(['general-psychology', 'development-psychology', 'educational-psychology', 'experimental-psychology', 'psychological-statistics', 'psychometrics'])
    expect(subjectsForExam('347').some((subject) => subject.id === 'counseling-psychology')).toBe(true)
    expect(subjectForChapter('development')).toBe('development-psychology')
  })

  it('counts subject deletion impact before removing custom subjects', () => {
    const state = configured()
    const impact = subjectImpact(GENERAL_SUBJECT_ID, state, knowledgePoints, questions)
    expect(impact.knowledgePoints).toBeGreaterThan(0)
    expect(impact.questions).toBeGreaterThan(0)
    expect(subjectImpact(PENDING_SUBJECT_ID, state, knowledgePoints, questions).questions).toBe(0)
  })
})

describe('spaced review', () => {
  it('resets on a wrong answer and masters after three correct reviews', () => {
    let mistake = createMistake('intro-q-1', today, '2026-07-24T08:00:00.000Z')
    expect(mistake.nextReviewDate).toBe('2026-07-25')
    expect(isDue(mistake, '2026-07-25')).toBe(true)
    mistake = applyReview(mistake, true, '2026-07-25', '2026-07-25T08:00:00.000Z')
    mistake = applyReview(mistake, true, mistake.nextReviewDate, '2026-07-28T08:00:00.000Z')
    mistake = applyReview(mistake, true, mistake.nextReviewDate, '2026-08-04T08:00:00.000Z')
    expect(mistake.status).toBe('mastered')
    expect(mistake.consecutiveCorrect).toBe(3)
  })

  it('returns a mastered item to learning after another error', () => {
    const mastered = { ...createMistake('intro-q-1', today, ''), status: 'mastered' as const, reviewStage: 3, consecutiveCorrect: 3, nextReviewDate: '' }
    const result = applyReview(mastered, false, today, '2026-07-24T08:00:00.000Z')
    expect(result.status).toBe('learning')
    expect(result.reviewStage).toBe(0)
  })
})

describe('daily planner', () => {
  it('never exceeds the configured budget', () => {
    const plan = generatePlan(configured(), today, chapters, knowledgePoints, questions)
    expect(plan.tasks.reduce((sum, task) => sum + task.minutes, 0)).toBeLessThanOrEqual(90)
    expect(plan.tasks.some((task) => task.type === 'practice')).toBe(true)
    expect(plan.tasks.some((task) => task.type === 'learn')).toBe(true)
    expect(plan.tasks.every((task) => ['morning', 'afternoon', 'evening'].includes(task.slot))).toBe(true)
    expect(plan.tasks.filter((task) => task.slot === 'morning').reduce((sum, task) => sum + task.minutes, 0)).toBeLessThanOrEqual(30)
  })

  it('prioritizes an overdue mistake', () => {
    const state = configured()
    state.mistakes = [{ ...createMistake('intro-q-1', '2026-07-20', ''), nextReviewDate: '2026-07-21' }]
    const plan = generatePlan(state, today, chapters, knowledgePoints, questions)
    expect(plan.tasks.some((task) => task.type === 'review')).toBe(true)
  })

  it('can add exploration review when time remains', () => {
    const state = configured()
    state.knowledgeProgress = Object.fromEntries(knowledgePoints.map((point) => [point.id, true]))
    const plan = generatePlan(state, today, chapters, knowledgePoints, questions)
    expect(plan.tasks.some((task) => task.type === 'explore')).toBe(true)
  })

  it('does not schedule disabled subjects', () => {
    const state = configured()
    state.subjects = state.subjects.map((subject) => subject.id === GENERAL_SUBJECT_ID ? { ...subject, enabled: false } : subject)
    const plan = generatePlan(state, today, chapters, knowledgePoints, questions)
    expect(plan.tasks.every((task) => task.subjectId !== GENERAL_SUBJECT_ID)).toBe(true)
  })
})

describe('exploration workspace helpers', () => {
  it('creates cards, sessions and branches', () => {
    const card = createStudyCard({ title: '工作记忆', content: '工作记忆强调临时存储与加工。', sourceType: 'knowledge', examCode: '312', chapterId: 'learning', tags: ['记忆'] })
    const { session, node } = createSession(card)
    const child = branchCard(card, 'compare')
    expect(session.originType).toBe('knowledge')
    expect(node.cardId).toBe(card.id)
    expect(child.sourceId).toBe(card.id)
    expect(child.tags).toContain(relationLabels.compare)
    expect(child.upstreamCardId).toBe(card.id)
  })

  it('maps old exploration actions to the new five learning semantics', () => {
    expect(normalizeRelation('deepen')).toBe('drilldown')
    expect(normalizeRelation('example')).toBe('diverge')
    expect(normalizeRelation('mnemonic')).toBe('summarize')
    expect(normalizeRelation('question')).toBe('practice')
    const edge = createEdge('session-1', 'node-1', { id: 'node-2', sessionId: 'session-1', cardId: 'card-2', title: '子卡片', createdAt: today }, 'example')
    expect(edge.relation).toBe('diverge')
    expect(edge.label).toBe(relationLabels.diverge)
  })

  it('turns an exploration card into notes and practice questions', () => {
    const card = createStudyCard({ title: '遗忘曲线', content: '艾宾浩斯遗忘曲线提示复习要及时。', sourceType: 'prompt', examCode: '347', chapterId: 'learning', tags: ['高频'] })
    const note = cardToNote(card)
    const question = generatedQuestionFromCard(card)
    expect(note.blocks.some((block) => block.studyCardId === card.id)).toBe(true)
    expect(question.generatedFromCardId).toBe(card.id)
    expect(question.options).toHaveLength(4)
  })

  it('builds chapter mindscape status from cards and mistakes', () => {
    const state = configured()
    const card = createStudyCard({ title: '感觉阈限', content: '绝对阈限与差别阈限。', sourceType: 'knowledge', examCode: '312', chapterId: 'perception' })
    const map = buildMindscape(chapters, knowledgePoints, questions, [card], [{ ...createMistake('perception-q-1', today, ''), status: 'learning' }], state)
    const sensation = map.find((item) => item.chapter.id === 'perception')
    expect(sensation?.meta.cardCount).toBe(1)
    expect(sensation?.status).toBe('有错题')
  })
})

describe('note domain helpers', () => {
  const draft: NoteAiDraft = {
    recognizedText: '记忆包括编码、保持和提取。',
    integratedNote: '记忆过程包括编码、保持、提取三个环节。',
    outline: { title: '记忆大纲', items: ['编码', '保持', '提取'] },
    mindMap: { id: 'root', title: '记忆', children: [{ id: 'encoding', title: '编码', children: [] }] },
    knowledgePointSuggestions: ['记忆过程'],
    reviewAdvice: '用艾宾浩斯曲线安排复习。',
    confidence: 0.8,
  }
  const note = (): Note => ({
    id: 'note-1',
    title: '学习与记忆',
    examCode: '312',
    chapterId: 'learning',
    knowledgePointIds: [],
    tags: ['记忆', '重点'],
    blocks: [{ id: 'b1', type: 'heading', content: '记忆', level: 2 }, { id: 'b2', type: 'paragraph', content: '编码与提取' }],
    sourceLinks: [],
    syncStatus: 'local',
    createdAt: '2026-07-24T00:00:00.000Z',
    updatedAt: '2026-07-24T00:00:00.000Z',
  })

  it('filters notes and exports markdown', () => {
    const notes: Note[] = [note(), { ...note(), id: 'note-2', title: '社会心理学', tags: ['社会'], examCode: '347', blocks: [{ id: 'b3', type: 'paragraph', content: '从众与服从' }] }]
    expect(filterNotes(notes, { search: '编码' })).toHaveLength(1)
    expect(filterNotes(notes, { examCode: '347' })[0].title).toBe('社会心理学')
    const markdown = noteToMarkdown(notes[0])
    expect(markdown).toContain('# 学习与记忆')
    expect(markdown).toContain('## 记忆')
  })

  it('applies and discards AI drafts safely', () => {
    const withDraft = { ...note(), aiDraft: draft }
    const applied = applyAiDraft(withDraft)
    expect(applied.aiDraft).toBeUndefined()
    expect(applied.blocks.some((block) => block.content.includes('记忆过程'))).toBe(true)
    expect(discardAiDraft(withDraft).aiDraft).toBeUndefined()
  })

  it('tracks AI jobs and note review activity', () => {
    const job = createAiJob('note-1', 'ocr', 'asset-1')
    expect(job.retryCount).toBe(0)
    expect(retryAiJob({ ...job, status: 'error', error: '失败' }).retryCount).toBe(1)
    const result = markNoteReviewed(note(), today)
    expect(result.note.reviewStatus).toBe('reviewed')
    expect(result.activity.type).toBe('note')
    expect(result.activity.noteId).toBe('note-1')
  })
})

describe('interactive study OS helpers', () => {
  it('annotates terms with longest-match and no overlapping ranges', () => {
    const entries = buildTermEntries([
      { id: 'kp-1', chapterId: 'learning', title: '记忆', summary: '个体保存和提取经验的过程。', importance: '基础' },
      { id: 'kp-2', chapterId: 'learning', title: '工作记忆', summary: '临时存储并加工信息的系统。', importance: '重点' },
    ])
    const annotations = annotateTerms('工作记忆不是简单的短时记忆。', entries)
    expect(annotations[0].text).toBe('工作记忆')
    expect(annotations.filter((item) => item.text === '记忆')).toHaveLength(1)
    expect(annotations[0].end).toBeLessThanOrEqual(annotations[1].start)
  })

  it('records selection sources and creates action drafts', () => {
    const selection = createSelectionSource({ sourceType: 'explore-card', sourceId: 'card-1', text: '编码、保持、提取是记忆的三个环节。', examCode: '312', chapterId: 'learning' })
    const draft = createSelectionDraft(selection, 'recite')
    expect(selection.sourceId).toBe('card-1')
    expect(draft.selectionSourceId).toBe(selection.id)
    expect(draft.status).toBe('draft')
  })

  it('creates de-duplicated recite items and tracks review status', () => {
    const item = createReciteItem({ sourceType: 'term', sourceId: 'term-working-memory', title: '工作记忆', content: '临时存储并加工信息。', examCode: '312', chapterId: 'learning' })
    const duplicate = createReciteItem({ sourceType: 'term', sourceId: 'term-working-memory', title: '工作记忆', content: '同一个术语再次加入。', examCode: '312' })
    expect(duplicate.id).toBe(item.id)
    const reviewed = markReciteReviewed(item)
    const mastered = markReciteReviewed(reviewed, true)
    expect(mastered.status).toBe('mastered')
    expect(reciteStats([mastered]).masteryRate).toBe(100)
  })
})

describe('classification center helpers', () => {
  it('collects pending questions, archives and notes', () => {
    const state = configured()
    const pendingQuestion = { ...questions[0], id: 'pending-q', subjectId: 'pending-classification' }
    const items = collectPendingClassifications(state, {
      archiveItems: [{ id: 'archive-1', name: '未归类资料.pdf', mimeType: 'application/pdf', size: 1000, createdAt: today, folder: '默认', tags: [], subjectId: 'pending-classification', blob: new Blob(['x']) }],
      questionSets: [{ id: 'set-1', name: '导入题', sourceFileName: 'test.csv', createdAt: today, questions: [pendingQuestion] }],
      notes: [{ id: 'note-pending', title: '未归类笔记', examCode: '312', subjectId: 'pending-classification', knowledgePointIds: [], tags: [], blocks: [], sourceLinks: [], syncStatus: 'local', createdAt: today, updatedAt: today }],
      questions,
    })
    expect(items.map((item) => item.type)).toEqual(expect.arrayContaining(['question', 'archive', 'note']))
  })

  it('patches classification metadata without changing content', () => {
    const question = { ...questions[0], subjectId: 'pending-classification' }
    const patched = patchQuestion(question, { subjectId: 'general-psychology', chapterId: 'learning', knowledgePointId: 'learning-kp-1' })
    expect(patched.stem).toBe(question.stem)
    expect(patched.subjectId).toBe('general-psychology')
    expect(patched.chapterId).toBe('learning')
    expect(applyClassificationPatch({ title: '资料', subjectId: 'pending-classification' }, { subjectId: 'psychometrics' }).subjectId).toBe('psychometrics')
  })

  it('calculates subject plan coverage and gap warnings', () => {
    const state = configured()
    const rows = subjectPlanCoverage(state, { archiveItems: [], questionSets: [], questions, notes: [], reciteItems: [] }, subjectsForExam('312'))
    const statistics = rows.find((row) => row.subjectId === 'psychological-statistics')
    expect(statistics?.warnings).toContain('缺题库')
    const general = rows.find((row) => row.subjectId === 'general-psychology')
    expect(general?.questionCount).toBeGreaterThan(0)
  })
})

describe('agent-native study system helpers', () => {
  it('builds an agent context from local learning data', () => {
    const state = configured()
    state.plans[today] = { date: today, generatedAt: today, budgetMinutes: 30, tasks: [{ id: 'task-1', date: today, type: 'learn', title: '学习', minutes: 10, targetId: 'kp', completed: false, slot: 'morning' }] }
    const context = buildAgentContext(state, { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    expect(context.candidateName).toBe('测试同学')
    expect(context.unfinishedTaskCount).toBe(1)
    expect(context.activeSubjectCount).toBeGreaterThan(0)
  })

  it('detects common local agent intents without AI', () => {
    expect(detectAgentIntent('我今天只有 30 分钟')).toBe('plan')
    expect(detectAgentIntent('帮我复盘这道错题为什么错')).toBe('mistake')
    expect(detectAgentIntent('这个资料应该归类到哪科')).toBe('classify')
    expect(detectAgentIntent('生成一个背诵口诀')).toBe('recite')
  })

  it('creates drafts first and only marks them applied after confirmation', () => {
    const draft = createAgentActionDraft({ sessionId: 'agent-1', intent: 'explore', tool: 'createStudyCard', title: '工作记忆', description: '生成探索卡片', payload: { title: '工作记忆' } })
    expect(draft.status).toBe('draft')
    expect(applyAgentActionDraft(draft).status).toBe('applied')
  })

  it('returns structured fallback recommendations and drafts', () => {
    const context = buildAgentContext(configured(), { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    const reply = fallbackAgentReply('工作记忆和短时记忆怎么区分？', context, 'agent-1')
    expect(reply.intent).toBe('explore')
    expect(reply.actionDrafts[0].tool).toBe('createStudyCard')
    expect(reply.recommendations.length).toBeGreaterThan(0)
  })

  it('uses matched local knowledge instead of a generic fallback template', () => {
    const context = buildAgentContext(configured(), { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    const reply = fallbackAgentReply('精神分析的主要内容是什么？', context, 'agent-local-knowledge')
    expect(reply.message).toContain('本我')
    expect(reply.message).not.toContain('可以先抓三层')
  })
})

describe('agent learning evidence and next action', () => {
  it('attaches local evidence to agent context and proposed drafts', () => {
    const state = configured()
    const context = buildAgentContext(state, { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    expect(context.evidence.some((item) => item.kind === 'knowledgePoint')).toBe(true)
    const reply = fallbackAgentReply('工作记忆和短时记忆怎么区分？', context, 'agent-evidence')
    expect(reply.actionDrafts[0].evidence?.length).toBeGreaterThan(0)
  })

  it('prioritizes due mistakes before unfinished plans and other workspaces', () => {
    const state = configured()
    state.plans[today] = { date: today, generatedAt: today, budgetMinutes: 30, tasks: [{ id: 'task-1', date: today, type: 'learn', title: '学习', minutes: 10, targetId: 'kp', completed: false, slot: 'morning' }] }
    state.mistakes = [{ ...createMistake('intro-q-1', today, ''), nextReviewDate: today }]
    const context = buildAgentContext(state, { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    expect(primaryAgentAction(context).id).toBe('due-mistakes')
    expect(primaryAgentAction({ ...context, dueMistakeCount: 0 }).id).toBe('finish-plan')
  })
})
describe('Explore automatic capture helpers', () => {
  it('keeps only valid capture questions practice ready', () => {
    expect(isPracticeReady({ stem: '工作记忆的核心特点是？', options: ['加工', '遗忘', '测量', '诊断'], answer: 0 })).toBe(true)
    expect(isPracticeReady({ stem: '不完整题目', options: ['A'], answer: 0 })).toBe(false)
  })

  it('normalizes model answers and caps question imports', () => {
    const analysis = normalizeCaptureAnalysis({ kind: 'question', title: '练习题', confidence: 0.88, questions: Array.from({ length: 24 }, (_, index) => ({ stem: `题目 ${index}`, options: ['A', 'B', 'C', 'D'], answer: 'A' })) })
    expect(analysis.questions).toHaveLength(20)
    expect(analysis.questions[0].answer).toBe(0)
  })

  it('routes unavailable analysis to a pending capture record', () => {
    const analysis = pendingCaptureAnalysis('一段还没有确定归属的资料', '模型不可用')
    expect(analysis.kind).toBe('uncertain')
    expect(analysis.confidence).toBe(0)
    expect(analysis.reason).toContain('模型不可用')
  })
})


describe('agent-first learning run planning helpers', () => {
  it('prioritizes next best actions by learning evidence', () => {
    const state = configured()
    state.mistakes = [{ ...createMistake('intro-q-1', today, ''), nextReviewDate: today }]
    const context = buildAgentContext(state, { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    const actions = nextBestActions(context)
    expect(actions[0].id).toBe('due-mistakes')
    expect(actions[0].reason).toContain('错题')
    expect(actions[0].cta).toBeTruthy()
  })

  it('falls back to asking the agent when no strong evidence exists', () => {
    const context = { ...buildAgentContext(configured(), { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today), evidence: [], unfinishedTaskCount: 0, dueMistakeCount: 0, pendingClassificationCount: 0, reciteCount: 0 }
    expect(nextBestActions(context)[0].id).toBe('ask-agent')
  })

  it('defines executable tools with guardrails and validates drafts', () => {
    expect(executableAgentTools.some((tool) => tool.name === 'createStudyCard' && tool.supportsUndo)).toBe(true)
    const draft = createAgentActionDraft({ sessionId: 'agent-run-test', intent: 'explore', tool: 'createStudyCard', title: '', description: '', payload: {} })
    expect(validateAgentDraft(draft)).toContain('草稿')
    const planDraft = createAgentActionDraft({ sessionId: 'agent-run-test', intent: 'plan', tool: 'createPlanTask', title: '路线', description: '30 分钟复习', payload: { steps: ['看知识点'] } })
    expect(validateAgentDraft(planDraft)).toBe('')
  })

  it('keeps old and new AgentRun statuses type-compatible', () => {
    const run = { id: 'run-1', sessionId: 's1', input: '问题', intent: 'explore' as const, contextSummary: 'summary', evidence: [], draftIds: [], status: 'waiting_confirmation' as const, phaseHistory: [{ status: 'observing' as const, at: today, message: '观察状态' }], createdAt: today }
    expect(run.status).toBe('waiting_confirmation')
    expect(run.phaseHistory[0].status).toBe('observing')
  })
})
describe('stability guards and Agent execution planning', () => {
  it('detects replacement characters, repeated question marks and mojibake', () => {
    expect(scanTextIntegrity('正常中文内容')).toEqual([])
    expect(scanTextIntegrity('异常' + ['?', '?', '?'].join('') + '内容')).toContain('repeated-question-marks')
    expect(scanTextIntegrity('异常\uFFFD内容')).toContain('replacement-character')
    expect(scanTextIntegrity('\u701b\uFE42\u4F3F')).toContain('mojibake')
  })

  it('guards Learning Run transitions and reconciles multiple drafts', () => {
    const first = createAgentActionDraft({ sessionId: 'session-run', intent: 'explore', tool: 'createStudyCard', title: '卡片', description: '内容', payload: { title: '卡片' } })
    const second = createAgentActionDraft({ sessionId: 'session-run', intent: 'recite', tool: 'createReciteItem', title: '背诵', description: '内容', payload: { title: '背诵' } })
    const base = { id: 'run-guard', sessionId: 'session-run', input: '问题', intent: 'explore' as const, contextSummary: '摘要', evidence: [], draftIds: [first.id, second.id], status: 'waiting_confirmation' as const, phaseHistory: [], createdAt: today }
    expect(canTransitionAgentRun('waiting_confirmation', 'committing')).toBe(true)
    expect(canTransitionAgentRun('observing', 'completed')).toBe(false)
    expect(() => transitionAgentRun({ ...base, status: 'observing' }, 'completed', '非法跳转')).toThrow()
    const committing = transitionAgentRun(base, 'committing', '开始写入')
    const stillWaiting = reconcileAgentRunDrafts(committing, [{ ...first, status: 'applied' }, second])
    expect(stillWaiting.status).toBe('waiting_confirmation')
    const completed = reconcileAgentRunDrafts(stillWaiting, [{ ...first, status: 'applied' }, { ...second, status: 'discarded' }])
    expect(completed.status).toBe('completed')
  })

  it('builds a card mutation plan with real asset ids without writing first', async () => {
    const draft = createAgentActionDraft({ sessionId: 'mutation-plan', intent: 'explore', tool: 'createStudyCard', title: '工作记忆', description: '工作记忆说明', payload: { title: '工作记忆', content: '容量有限且参与加工。', sourceMessageId: 'message-1' } })
    const plan = await buildToolMutationPlan(draft, configured(), today)
    expect(plan.puts.map((entry) => entry.store)).toEqual(expect.arrayContaining(['studyCards', 'explorationSessions', 'explorationNodes']))
    expect(plan.assetIds).toHaveLength(3)
    expect(draft.status).toBe('draft')
  })

  it('keeps generic classification as navigation instead of a fake write draft', () => {
    const context = buildAgentContext(configured(), { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    const reply = fallbackAgentReply('这个资料应该归类到哪科', { ...context, pendingClassificationCount: 2 }, 'classify-session')
    expect(reply.actionDrafts.some((draft) => draft.tool === 'classifyContent')).toBe(false)
    const invalid = createAgentActionDraft({ sessionId: 'classify-session', intent: 'classify', tool: 'classifyContent', title: '归类', description: '归类建议', payload: {} })
    expect(validateAgentDraft(invalid)).toContain('写回目标')
  })

  it('raises a recent wrong answer above unfinished plan work', () => {
    const state = configured()
    state.plans[today] = { date: today, generatedAt: today, budgetMinutes: 30, tasks: [{ id: 'task-recent-wrong', date: today, type: 'learn', title: '学习', minutes: 10, targetId: 'kp', completed: false, slot: 'morning' }] }
    state.answers = [{ id: 'answer-wrong', questionId: 'intro-q-1', selected: 0, correct: false, answeredAt: today, date: today, durationSeconds: 10 }]
    const context = buildAgentContext(state, { archiveItems: [], questionSets: [], notes: [], studyCards: [], reciteItems: [] }, today)
    expect(context.recentWrongCount).toBe(1)
    expect(nextBestActions(context)[0].id).toBe('due-mistakes')
    expect(nextBestActions(context)[0].title).toContain('答错')
  })
})
