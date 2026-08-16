import { chapters, knowledgePoints } from '../content'
import { createAgentActionDraft } from './agent'
import { requestJson } from './aiRequest'
import { activeSubjects, subjectForChapter } from './subjects'
import { agentActionDraftDb, agentRunDb, commitCaptureAssets, questionSetDb, undoCaptureAssets } from '../indexedDb'
import type { AgentCaptureJob, AgentRun, AgentToolRun, CaptureAnalysisResult, CaptureQuestionDraft, Note, Question, QuestionSet, StorageState } from '../types'

export const EXPLORE_CAPTURE_SOURCE_URL = 'https://ai.explore.poker/chat'
export const AUTO_CAPTURE_QUESTION_SET_ID = 'agent-auto-capture-questions'
const MAX_CAPTURE_QUESTIONS = 20

function uid(prefix: string) { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }

export function isPracticeReady(question: CaptureQuestionDraft) {
  return Boolean(question.stem.trim() && question.options?.length === 4 && question.options.every((item) => item.trim()) && typeof question.answer === 'number' && question.answer >= 0 && question.answer < 4)
}

export function normalizeCaptureAnalysis(value: unknown): CaptureAnalysisResult {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const kind = ['note', 'question', 'mixed', 'uncertain'].includes(String(raw.kind)) ? String(raw.kind) as CaptureAnalysisResult['kind'] : 'uncertain'
  const questions = Array.isArray(raw.questions) ? raw.questions.slice(0, MAX_CAPTURE_QUESTIONS).flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as Record<string, unknown>
    const options = Array.isArray(candidate.options) ? candidate.options.map((option) => String(option).trim()).filter(Boolean).slice(0, 4) : undefined
    const answer = typeof candidate.answer === 'number' ? candidate.answer : typeof candidate.answer === 'string' && /^[A-D]$/i.test(candidate.answer) ? candidate.answer.toUpperCase().charCodeAt(0) - 65 : undefined
    const stem = String(candidate.stem ?? '').trim()
    return stem ? [{ stem, options, answer, explanation: String(candidate.explanation ?? '').trim() || undefined, difficulty: ['基础', '进阶', '挑战'].includes(String(candidate.difficulty)) ? candidate.difficulty as CaptureQuestionDraft['difficulty'] : '基础', frequency: ['高频', '常考', '常规', '了解'].includes(String(candidate.frequency)) ? candidate.frequency as CaptureQuestionDraft['frequency'] : '了解' }] : []
  }) : []
  return {
    kind,
    title: String(raw.title ?? '').trim() || 'Explore 自动归档',
    summary: String(raw.summary ?? '').trim(),
    integratedNote: String(raw.integratedNote ?? '').trim() || undefined,
    questions,
    subjectId: String(raw.subjectId ?? '').trim() || undefined,
    chapterId: String(raw.chapterId ?? '').trim() || undefined,
    knowledgePointId: String(raw.knowledgePointId ?? '').trim() || undefined,
    confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0)),
    reason: String(raw.reason ?? '').trim() || undefined,
  }
}

export function pendingCaptureAnalysis(rawText: string, reason: string): CaptureAnalysisResult {
  return { kind: 'uncertain', title: rawText.split(/\r?\n/).find(Boolean)?.trim().slice(0, 36) || '待处理 Explore 内容', summary: '', questions: [], confidence: 0, reason }
}

export async function analyzeCapture(rawText: string, state: StorageState) {
  const subjects = activeSubjects(state).map((subject) => ({ id: subject.id, name: subject.name }))
  const result = await requestJson<unknown>('/api/captures/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText, examCode: state.settings?.examCode ?? '312', subjects, chapters: chapters.map((chapter) => ({ id: chapter.id, title: chapter.title, subjectId: chapter.subjectId })), knowledgePoints: knowledgePoints.map((point) => ({ id: point.id, title: point.title, chapterId: point.chapterId, subjectId: point.subjectId })) }),
  }, { timeoutMs: 12000, connectingAfterMs: 1200 })
  return normalizeCaptureAnalysis(result)
}

function buildQuestion(draft: CaptureQuestionDraft, analysis: CaptureAnalysisResult): Question {
  const ready = isPracticeReady(draft)
  return {
    id: uid('auto-capture-question'), subjectId: analysis.subjectId, chapterId: analysis.chapterId || 'pending-classification', knowledgePointId: analysis.knowledgePointId || 'pending-classification', type: 'single', stem: draft.stem,
    options: ready ? draft.options! : ['待补全选项 A', '待补全选项 B', '待补全选项 C', '待补全选项 D'], answer: ready ? draft.answer! : 0,
    explanation: draft.explanation || '', tags: ['Explore', '自动归档', ready ? '可练习' : '待补全'], difficulty: draft.difficulty || '基础', frequency: draft.frequency || '了解', sourceType: '用户录入', questionSetId: AUTO_CAPTURE_QUESTION_SET_ID, practiceReady: ready,
    userNote: `来源：${EXPLORE_CAPTURE_SOURCE_URL}`,
  }
}

function buildNote(rawText: string, analysis: CaptureAnalysisResult, state: StorageState, questionSetId?: string): Note {
  const now = new Date().toISOString()
  const isPending = analysis.kind === 'uncertain' || analysis.confidence < 0.55
  return {
    id: uid('auto-capture-note'), title: analysis.title, examCode: state.settings?.examCode ?? '312', subjectId: analysis.subjectId || subjectForChapter(analysis.chapterId), chapterId: analysis.chapterId, knowledgePointIds: analysis.knowledgePointId ? [analysis.knowledgePointId] : [], questionSetId, tags: ['Explore', '自动归档', ...(isPending ? ['待处理'] : [])],
    blocks: [{ id: uid('block'), type: 'heading', content: 'Explore 原文' }, { id: uid('block'), type: 'paragraph', content: rawText }, ...(analysis.integratedNote ? [{ id: uid('block'), type: 'heading' as const, content: 'AI 整理' }, { id: uid('block'), type: 'paragraph' as const, content: analysis.integratedNote }] : [])],
    sourceLinks: [{ provider: 'link', url: EXPLORE_CAPTURE_SOURCE_URL, title: 'Explore Chat' }], syncStatus: 'local', reviewStatus: 'new', createdAt: now, updatedAt: now,
  }
}

export async function commitAutoCapture(input: { rawText: string; analysis: CaptureAnalysisResult; state: StorageState; sessionId: string; failureReason?: string }) {
  const now = new Date().toISOString()
  const uncertain = input.analysis.kind === 'uncertain' || input.analysis.confidence < 0.55
  const validQuestions = uncertain ? [] : input.analysis.questions.slice(0, MAX_CAPTURE_QUESTIONS).map((question) => buildQuestion(question, input.analysis))
  const sets = await questionSetDb.list()
  const existing = sets.find((set) => set.id === AUTO_CAPTURE_QUESTION_SET_ID)
  const questionSet = validQuestions.length ? existing ? { ...existing, questions: [...existing.questions, ...validQuestions] } : { id: AUTO_CAPTURE_QUESTION_SET_ID, name: 'Agent 自动归档题目', sourceFileName: 'Explore 自动归档', createdAt: now, questions: validQuestions } : undefined
  const note = buildNote(input.rawText, input.analysis, input.state, questionSet?.id)
  const runId = uid('agent-run')
  const job: AgentCaptureJob = { id: uid('capture'), sessionId: input.sessionId, sourceUrl: EXPLORE_CAPTURE_SOURCE_URL, rawText: input.rawText, status: uncertain ? 'needs-review' : 'archived', analysis: input.analysis, noteId: note.id, questionSetId: questionSet?.id, createdQuestionIds: validQuestions.map((question) => question.id), createdQuestionSet: Boolean(questionSet && !existing), createdAt: now, updatedAt: now, runId, undoExpiresAt: new Date(Date.now() + 30_000).toISOString() }
  const toolRun: AgentToolRun = { id: uid('agent-tool'), sessionId: input.sessionId, tool: 'classifyContent', status: 'success', message: uncertain ? '未可靠识别，已存入待处理笔记。' : `已自动归档为笔记${validQuestions.length ? `与 ${validQuestions.length} 道题目` : ''}。`, createdAt: now, sourceType: 'exploreCapture', resultSummary: input.analysis.kind }
  const draft = uncertain ? createAgentActionDraft({ sessionId: input.sessionId, intent: 'classify', tool: 'classifyContent', title: input.analysis.title, description: input.analysis.reason || 'Explore 内容需要手工确认归类。', payload: { captureJobId: job.id, noteId: note.id, sourceType: 'exploreCapture' }, role: 'ClassifyAgent' }) : undefined
  if (draft) job.draftId = draft.id
  const run: AgentRun = { id: runId, sessionId: input.sessionId, input: input.rawText, intent: uncertain ? 'classify' : validQuestions.length ? 'explore' : 'note', contextSummary: uncertain ? 'Explore 内容已保存为待处理笔记。' : 'Explore 内容已自动归档。', evidence: [], draftIds: draft ? [draft.id] : [], status: draft ? 'waiting_confirmation' : 'completed', phaseHistory: [
    { status: 'observing', at: now, message: '接收 Explore 粘贴内容。' },
    { status: 'retrieving', at: now, message: '匹配当前科目、模块和知识点。' },
    { status: 'deciding', at: now, message: '判断内容类型：' + input.analysis.kind },
    { status: 'drafting', at: now, message: validQuestions.length ? '生成原文笔记和题目。' : '生成原文笔记。' },
    { status: draft ? 'waiting_confirmation' : 'completed', at: now, message: draft ? '等待用户确认归类草稿。' : '自动归档完成。' },
  ], recommendationIds: [], toolNames: ['classifyContent'], createdAt: now, completedAt: draft ? undefined : now }
  await commitCaptureAssets({ note, questionSet, job, toolRun, draft, run })
  return job
}

export async function undoAutoCapture(job: AgentCaptureJob) {
  if (!job.undoExpiresAt || Date.parse(job.undoExpiresAt) < Date.now()) throw new Error('本次归档的撤销时间已结束。')
  const sets = await questionSetDb.list()
  const current = job.questionSetId ? sets.find((set) => set.id === job.questionSetId) : undefined
  const nextQuestionSet = current ? { ...current, questions: current.questions.filter((question) => !job.createdQuestionIds.includes(question.id)) } : undefined
  await undoCaptureAssets({ job, nextQuestionSet, deleteQuestionSet: Boolean(current && job.createdQuestionSet && nextQuestionSet?.questions.length === 0), toolRun: { id: uid('agent-tool'), sessionId: job.sessionId, tool: 'classifyContent', status: 'success', message: '已撤销本次 Explore 自动归档。', createdAt: new Date().toISOString(), sourceType: 'exploreCapture', resultSummary: 'reverted' } })
  if (job.runId) {
    const run = (await agentRunDb.list()).find((item) => item.id === job.runId)
    if (run) {
      const at = new Date().toISOString()
      await agentRunDb.put({ ...run, status: 'reverted', completedAt: at, phaseHistory: [...(run.phaseHistory ?? []), { status: 'reverted', at, message: '用户撤销了本次 Explore 自动归档。' }] })
      window.dispatchEvent(new CustomEvent('agent-runs-updated'))
    }
  }
}

export async function savePendingCapture(rawText: string, state: StorageState, sessionId: string, reason: string) {
  return commitAutoCapture({ rawText, analysis: pendingCaptureAnalysis(rawText, reason), state, sessionId, failureReason: reason })
}
