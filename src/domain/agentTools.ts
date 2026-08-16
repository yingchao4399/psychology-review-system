import { addActivity } from './actions'
import { createAgentPlanTasks } from './agent'
import { createSession, createStudyCard } from './explore'
import { createReciteItem, defaultRecitePack, DEFAULT_RECITE_PACK_ID } from './recite'
import { subjectForChapter } from './subjects'
import { agentActionDraftDb, agentRunDb, agentToolRunDb, atomicMultiPut, explorationNodeDb, explorationSessionDb, noteDb, questionSetDb, reciteItemDb, recitePackDb, studyCardDb } from '../indexedDb'
import type { AgentActionDraft, Question, StorageState } from '../types'
import { reconcileAgentRunDrafts } from './agentRunState'

type StateUpdater = (next: StorageState | ((current: StorageState) => StorageState)) => void

function uid(prefix: string) { return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) }

const EXPLORE_CAPTURE_QUESTION_SET_ID = 'explore-capture-questions'

function textPayload(draft: AgentActionDraft, key: string) {
  const value = draft.payload[key]
  return typeof value === 'string' ? value.trim() : ''
}

function parseOptions(raw: string) {
  const options: string[] = []
  const pattern = /^\s*([A-Da-d])[\.、．:)）\s]+(.+)$/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(raw)) && options.length < 4) options.push(match[2].trim())
  return options
}

function parseAnswer(raw: string) {
  const explicit = raw.match(/(?:答案|正确选项|正确答案)\s*[:：]?\s*([A-Da-d])/i)?.[1]
  if (!explicit) return undefined
  return explicit.toUpperCase().charCodeAt(0) - 65
}

function firstMeaningfulLine(raw: string) {
  return raw.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || 'Explore 沉淀题目'
}

function buildQuestionFromDraft(draft: AgentActionDraft, state: StorageState): Question {
  const raw = textPayload(draft, 'rawText') || textPayload(draft, 'content') || draft.description
  const parsedOptions = parseOptions(raw)
  const answer = parseAnswer(raw)
  const practiceReady = parsedOptions.length === 4 && typeof answer === 'number'
  const stem = textPayload(draft, 'questionStem') || firstMeaningfulLine(raw).replace(/^题干[:：]?/, '').slice(0, 240)
  return {
    id: uid('explore-question'),
    subjectId: textPayload(draft, 'subjectId') || undefined,
    chapterId: textPayload(draft, 'chapterId') || 'pending-classification',
    knowledgePointId: textPayload(draft, 'knowledgePointId') || 'pending-classification',
    type: 'single',
    stem,
    options: practiceReady ? parsedOptions : ['待补充选项 A', '待补充选项 B', '待补充选项 C', '待补充选项 D'],
    answer: practiceReady ? answer : 0,
    explanation: textPayload(draft, 'explanation') || raw,
    tags: Array.from(new Set(['Explore网页', 'Agent草稿', practiceReady ? '可练习' : '待补全'])),
    difficulty: '基础',
    frequency: '了解',
    sourceType: '用户录入',
    questionSetId: EXPLORE_CAPTURE_QUESTION_SET_ID,
    practiceReady,
    userNote: '来源：' + (textPayload(draft, 'sourceUrl') || 'Explore 网页') + '；考试体系：' + (state.settings?.examCode ?? '312'),
  }
}

async function markDraft(draft: AgentActionDraft, status: AgentActionDraft['status'], toolStatus: 'success' | 'error', message: string) {
  const next = { ...draft, status, updatedAt: new Date().toISOString() }
  await agentActionDraftDb.put(next)
  await agentToolRunDb.put({ id: uid('agent-tool'), sessionId: draft.sessionId, draftId: draft.id, tool: draft.tool, status: toolStatus, message, createdAt: new Date().toISOString() })
  window.dispatchEvent(new CustomEvent('agent-drafts-updated'))
  return message
}

export async function discardAgentDraft(draft: AgentActionDraft, message = '已丢弃草稿。') {
  const next = { ...draft, status: 'discarded' as const, lastError: undefined, updatedAt: new Date().toISOString() }
  await agentActionDraftDb.put(next)
  await agentToolRunDb.put({ id: uid('agent-tool'), sessionId: draft.sessionId, draftId: draft.id, tool: draft.tool, status: 'success', message, createdAt: new Date().toISOString() })
  const runs = await agentRunDb.list().catch(() => [])
  const run = runs.filter((item) => item.sessionId === draft.sessionId && item.draftIds.includes(draft.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  if (run) {
    const drafts = (await agentActionDraftDb.list()).filter((item) => run.draftIds.includes(item.id))
    await agentRunDb.put(reconcileAgentRunDrafts(run, drafts, message))
  }
  window.dispatchEvent(new CustomEvent('agent-drafts-updated'))
  window.dispatchEvent(new CustomEvent('agent-runs-updated'))
  return message
}

export async function applyAgentDraftToLocalData(draft: AgentActionDraft, state: StorageState, update: StateUpdater, today: string) {
  try {
    if (draft.tool === 'createStudyCard') {
      const titleText = String(draft.payload.title || draft.title)
      const questionText = draft.payload.question ? `问题：${String(draft.payload.question)}` : ''
      const answerText = draft.payload.answer ? `Agent 解释：${String(draft.payload.answer)}` : ''
      const adviceText = draft.payload.reviewAdvice ? `复习建议：${String(draft.payload.reviewAdvice)}` : ''
      const fallbackContent = [questionText, answerText, adviceText].filter(Boolean).join('\n\n')
      const contentText = String(draft.payload.content || fallbackContent || draft.description)
      const tags = draft.payload.question ? ['Agent', '对话'] : ['Agent']
      const chapterId = textPayload(draft, 'chapterId') || undefined
      const subjectId = textPayload(draft, 'subjectId') || subjectForChapter(chapterId)
      const sourceTags = draft.payload.sourceType === 'exploreEmbed' ? ['Explore网页'] : []
      const card = createStudyCard({ title: titleText, content: contentText, sourceType: 'prompt', examCode: state.settings?.examCode ?? '312', subjectId, chapterId, knowledgePointIds: textPayload(draft, 'knowledgePointId') ? [textPayload(draft, 'knowledgePointId')] : [], tags: Array.from(new Set([...tags, ...sourceTags])) })
      const { session, node } = createSession(card)
      await atomicMultiPut([
        { store: 'studyCards', value: card as unknown as Record<string, unknown> },
        { store: 'explorationSessions', value: session as unknown as Record<string, unknown> },
        { store: 'explorationNodes', value: node as unknown as Record<string, unknown> },
      ])
      return markDraft(draft, 'applied', 'success', '已创建探索卡片。')
    }

    if (draft.tool === 'createNote' || draft.tool === 'reviewMistake' || draft.tool === 'summarizeContext') {
      const now = new Date().toISOString()
      const content = draft.tool === 'reviewMistake'
        ? `${String(draft.payload.source || draft.description)}\n\n复盘建议：先定位错误类型，再回到对应知识点做一次对比复述。`
        : String(draft.payload.content || draft.description)
      await noteDb.put({ id: uid('agent-note'), title: String(draft.payload.title || draft.title), examCode: state.settings?.examCode ?? '312', subjectId: textPayload(draft, 'subjectId') || subjectForChapter(textPayload(draft, 'chapterId') || undefined), chapterId: textPayload(draft, 'chapterId') || undefined, knowledgePointIds: textPayload(draft, 'knowledgePointId') ? [textPayload(draft, 'knowledgePointId')] : [], tags: Array.from(new Set(['Agent', ...(draft.payload.sourceType === 'exploreEmbed' ? ['Explore网页'] : [])])), blocks: [{ id: uid('block'), type: 'paragraph', content }], sourceLinks: textPayload(draft, 'sourceUrl') ? [{ provider: 'link', url: textPayload(draft, 'sourceUrl'), title: 'Explore Chat' }] : [], syncStatus: 'local', reviewStatus: 'new', createdAt: now, updatedAt: now })
      return markDraft(draft, 'applied', 'success', draft.tool === 'reviewMistake' ? '已把错题复盘保存为笔记草稿。' : '已创建笔记草稿。')
    }

    if (draft.tool === 'createQuestion') {
      const sets = await questionSetDb.list()
      const question = buildQuestionFromDraft(draft, state)
      const existing = sets.find((set) => set.id === EXPLORE_CAPTURE_QUESTION_SET_ID)
      const nextSet = existing
        ? { ...existing, questions: [...existing.questions, question] }
        : { id: EXPLORE_CAPTURE_QUESTION_SET_ID, name: 'Explore 沉淀题目', sourceFileName: 'Explore 网页', createdAt: new Date().toISOString(), questions: [question] }
      await questionSetDb.put(nextSet)
      return markDraft(draft, 'applied', 'success', question.practiceReady ? '已加入 Explore 沉淀题目，可进入题库练习。' : '已保存为 Explore 题目草稿，请补齐选项和答案后练习。')
    }

    if (draft.tool === 'createReciteItem') {
      const packs = await recitePackDb.list()
      const pack = packs.find((item) => item.id === DEFAULT_RECITE_PACK_ID) ?? defaultRecitePack(state.settings?.examCode ?? '312')
      if (!packs.some((item) => item.id === pack.id)) await recitePackDb.put(pack)
      await reciteItemDb.put(createReciteItem({ sourceType: 'selection', sourceId: draft.id, title: String(draft.payload.title || draft.title), content: String(draft.payload.content || draft.description), examCode: state.settings?.examCode ?? '312', subjectId: textPayload(draft, 'subjectId') || undefined, chapterId: textPayload(draft, 'chapterId') || undefined, tags: Array.from(new Set(['Agent', ...(draft.payload.sourceType === 'exploreEmbed' ? ['Explore网页'] : [])])) }))
      return markDraft(draft, 'applied', 'success', '已加入背诵包。')
    }

    if (draft.tool === 'createPlanTask') {
      update((current) => {
        const plan = current.plans[today] ?? { date: today, generatedAt: new Date().toISOString(), budgetMinutes: current.settings?.dailyMinutes ?? 30, tasks: [] }
        const additions = createAgentPlanTasks(today).map((task, index) => ({ ...task, id: `${today}:agent:${index}`, date: today }))
        return addActivity({ ...current, plans: { ...current.plans, [today]: { ...plan, tasks: [...plan.tasks.filter((task) => !task.id.includes(':agent:')), ...additions] } } }, { date: today, type: 'note', minutes: 1 })
      })
      return markDraft(draft, 'applied', 'success', '已把 Agent 30 分钟路线加入今日计划。')
    }

    if (draft.tool === 'classifyContent') {
      return markDraft(draft, 'applied', 'success', '已确认归类建议，请进入待归类中心批量处理。')
    }

    return markDraft(draft, 'discarded', 'error', '这个草稿需要到对应工作区继续处理。')
  } catch (error) {
    const message = error instanceof Error ? error.message : '应用失败'
    await agentToolRunDb.put({ id: uid('agent-tool'), sessionId: draft.sessionId, draftId: draft.id, tool: draft.tool, status: 'error', message, createdAt: new Date().toISOString() })
    throw error
  }
}


