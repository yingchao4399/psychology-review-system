import { chapters, knowledgePoints, questions } from '../content'
import { collectPendingClassifications, type ClassificationLibrary } from './classification'
import { activeSubjects, subjectForChapter, subjectName } from './subjects'
import { isDue } from './review'
import { primaryNextBestAction } from './agentNextAction'
import { executableAgentTools } from './agentToolRegistry'
import type { AgentActionDraft, AgentContextSnapshot, AgentDashboardInsight, AgentEvidence, AgentIntent, AgentRecommendation, AgentReply, AgentRole, AgentRun, AgentToolName, DailyTask, Note, ReciteItem, StorageState, StudyCard } from '../types'

export interface AgentLibrary extends ClassificationLibrary {
  notes: Note[]
  studyCards: StudyCard[]
  reciteItems: ReciteItem[]
}

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const agentToolRegistry = executableAgentTools
export function buildAgentContext(state: StorageState, library: AgentLibrary, date: string): AgentContextSnapshot {
  const plan = state.plans[date]
  const subjects = activeSubjects(state)
  const pendingClassificationCount = collectPendingClassifications(state, { ...library, questions: [...questions, ...(library.questionSets ?? []).flatMap((set) => set.questions)] }).length
  const dueMistakes = state.mistakes.filter((mistake) => isDue(mistake, date)).length
  const allQuestions = [...questions, ...(library.questionSets ?? []).flatMap((set) => set.questions)]
  const recentAnswers = state.answers.slice(-4).reverse()
  const recentWrongCount = state.answers.slice(-10).filter((answer) => !answer.correct).length
  const recentFocus = subjects.slice(0, 4).map((subject) => subject.name)
  const evidence: AgentEvidence[] = [
    ...(plan ? [{
      id: 'plan-' + date,
      kind: 'plan' as const,
      title: '今日学习计划',
      detail: '未完成 ' + plan.tasks.filter((task) => !task.completed).length + ' 项任务',
      href: '/',
      status: 'context' as const,
    }] : []),
    ...state.mistakes.filter((mistake) => isDue(mistake, date)).slice(0, 2).map((mistake) => ({
      id: 'mistake-' + mistake.questionId,
      kind: 'mistake' as const,
      title: '到期错题',
      detail: '复习阶段 ' + (mistake.reviewStage + 1),
      sourceId: mistake.questionId,
      href: '/mistakes',
      status: 'verified' as const,
    })),
    ...recentAnswers.map((answer) => {
      const question = allQuestions.find((item) => item.id === answer.questionId)
      return {
        id: 'practice-' + answer.id,
        kind: 'practice' as const,
        title: answer.correct ? '近期答题正确' : '近期答题错误',
        detail: question?.stem || `题目 ${answer.questionId}`,
        sourceId: answer.questionId,
        subjectId: question?.subjectId,
        chapterId: question?.chapterId,
        href: answer.correct ? '/practice' : '/mistakes',
        status: 'verified' as const,
      }
    }),
    ...library.notes.slice(0, 2).map((note) => ({
      id: 'note-' + note.id,
      kind: 'note' as const,
      title: note.title,
      detail: note.aiDraft ? '含待整理 AI 草稿' : '可作为复习依据',
      sourceId: note.id,
      subjectId: note.subjectId,
      chapterId: note.chapterId,
      href: '/notes',
      status: 'verified' as const,
    })),
    ...knowledgePoints
      .filter((point) => !point.subjectId || subjects.some((subject) => subject.id === point.subjectId))
      .slice(0, 2)
      .map((point) => ({
        id: 'knowledge-' + point.id,
        kind: 'knowledgePoint' as const,
        title: point.title,
        detail: point.summary,
        sourceId: point.id,
        subjectId: point.subjectId,
        chapterId: point.chapterId,
        href: '/knowledge',
        status: 'verified' as const,
      })),    ...library.studyCards.slice(0, 2).map((card) => ({
      id: 'card-' + card.id,
      kind: 'studyCard' as const,
      title: card.title,
      detail: '学习卡片：' + card.status,
      sourceId: card.id,
      subjectId: card.subjectId,
      chapterId: card.chapterId,
      href: '/explore',
      status: 'verified' as const,
    })),
  ]
  return {
    date,
    candidateName: state.settings?.candidateName || '考研同学',
    examCode: state.settings?.examCode ?? '312',
    activeSubjectCount: subjects.length,
    todayTaskCount: plan?.tasks.length ?? 0,
    unfinishedTaskCount: plan?.tasks.filter((task) => !task.completed).length ?? 0,
    dueMistakeCount: dueMistakes,
    recentWrongCount,
    pendingClassificationCount,
    noteCount: library.notes.length,
    archiveCount: library.archiveItems.length,
    reciteCount: library.reciteItems.length,
    recentFocus,
    evidence,
  }
}

export function primaryAgentAction(context: AgentContextSnapshot): AgentDashboardInsight {
  return primaryNextBestAction(context)
}
export function detectAgentIntent(input: string, context?: AgentContextSnapshot): AgentIntent {
  const text = input.toLowerCase()
  if (/计划|安排|今天|分钟|路线|复习节奏|30/.test(input)) return 'plan'
  if (/错题|错因|为什么错|复盘/.test(input)) return 'mistake'
  if (/归类|分类|哪科|科目|模块/.test(input) || ((context?.pendingClassificationCount ?? 0) > 0 && /处理|整理/.test(input))) return 'classify'
  if (/解释|探索|区别|对比|为什么|是什么|怎么区分|生成题/.test(input) || text.includes('?') || input.includes('？')) return 'explore'
  if (/背诵|速背|口诀|简答/.test(input)) return 'recite'
  if (/笔记|大纲|整理|思维导图/.test(input)) return 'note'
  return 'unknown'
}


function studyCardTitleFromQuestion(question: string) {
  const compact = question.replace(/\s+/g, ' ').trim()
  return compact.slice(0, 36) || 'Agent 学习卡片'
}

function localAnswerForQuestion(question: string, context: AgentContextSnapshot) {
  const topicHints: Record<string, string[]> = {
    精神分析: ['本我', '自我', '超我', '投射', '合理化'],
  }
  const hintedTitles = Object.entries(topicHints).find(([topic]) => question.includes(topic))?.[1] ?? []
  const directMatches = knowledgePoints.filter((point) => question.includes(point.title))
  const matchedChapter = chapters.find((chapter) => {
    const phrases = [chapter.title, ...chapter.description.split(/[、，。；与和/]/)]
      .map((phrase) => phrase.replace(/^(比较|理解|掌握|介绍)/, '').trim())
      .filter((phrase) => phrase.length >= 2)
    return phrases.some((phrase) => question.includes(phrase))
  })
  const chapterMatches = matchedChapter
    ? knowledgePoints.filter((point) => point.chapterId === matchedChapter.id)
    : []
  const matchedPoints = [...knowledgePoints.filter((point) => hintedTitles.includes(point.title)), ...directMatches, ...chapterMatches]
    .filter((point, index, items) => items.findIndex((item) => item.id === point.id) === index)
    .slice(0, 5)

  if (matchedPoints.length) {
    const chapterTitle = matchedChapter?.title ?? chapters.find((chapter) => chapter.id === matchedPoints[0].chapterId)?.title ?? '本地知识库'
    return [
      `模型暂时不可用，我先根据本地「${chapterTitle}」知识库回答：`,
      matchedPoints.map((point) => `- ${point.title}：${point.summary}`).join('\n'),
      `考研复习建议：先用一句话概括核心观点，再比较相邻概念，并结合一道题检验是否真正掌握。当前为 ${context.examCode} 备考口径。`,
    ].join('\n\n')
  }

  const focus = context.recentFocus.length ? context.recentFocus.join('、') : '当前启用科目'
  return [
    `模型暂时不可用，本地知识库也没有检索到能可靠回答「${question}」的直接依据。`,
    `你可以换成更具体的概念名称，或先到 ${focus} 上传教材/笔记后再问；系统不会再用空泛模板冒充正式答案。`,
  ].join('\n\n')
}

export function createQuestionStudyCardDraft(input: { sessionId: string; question: string; answer: string; context: AgentContextSnapshot; sourceMessageId?: string }): AgentActionDraft {
  const title = studyCardTitleFromQuestion(input.question)
  const reviewAdvice = '复习时先用一句话复述定义，再写出 1 个易混点和 1 个出题陷阱。'
  const anchorEvidence = input.context.evidence.find((item) => item.chapterId) ?? input.context.evidence[0]
  return createAgentActionDraft({
    sessionId: input.sessionId,
    intent: 'explore',
    tool: 'createStudyCard',
    title,
    description: '由本次 Agent 提问生成学习卡片，确认后进入探索卡片库。',
    payload: {
      title,
      question: input.question,
      answer: input.answer,
      reviewAdvice,
      sourceMessageId: input.sourceMessageId,
      content: `问题：${input.question}\n\nAgent 解释：${input.answer}\n\n复习建议：${reviewAdvice}`,
      examCode: input.context.examCode,
      subjectId: anchorEvidence?.subjectId,
      chapterId: anchorEvidence?.chapterId,
      knowledgePointId: anchorEvidence?.kind === 'knowledgePoint' ? anchorEvidence.sourceId : undefined,
    },
    role: 'ExploreAgent',
  })
}

function recommendation(id: string, label: string, description: string, intent: AgentIntent, tool?: AgentToolName, href?: string): AgentRecommendation {
  return { id, label, description, intent, tool, href }
}

export function createAgentActionDraft(input: { sessionId: string; intent: AgentIntent; tool: AgentToolName; title: string; description: string; payload: Record<string, unknown>; role?: AgentRole; evidence?: AgentEvidence[] }): AgentActionDraft {
  const now = new Date().toISOString()
  return { id: uid('agent-draft'), sessionId: input.sessionId, role: input.role ?? 'StudyOrchestratorAgent', intent: input.intent, tool: input.tool, title: input.title, description: input.description, payload: input.payload, evidence: input.evidence, status: 'draft', retryCount: 0, createdAt: now, updatedAt: now }
}

export function fallbackAgentReply(input: string, context: AgentContextSnapshot, sessionId = 'agent-local'): AgentReply {
  const intent = detectAgentIntent(input, context)
  const drafts: AgentActionDraft[] = []
  const recommendations: AgentRecommendation[] = []
  let message = `${context.candidateName}，我先按本地学习数据给你一个可执行建议。`

  if (intent === 'plan') {
    message = `我建议今天先用 30 分钟做一个小闭环：5 分钟看知识点，8 分钟背诵，10 分钟处理到期错题，5 分钟小测，最后 2 分钟写复盘。你现在有 ${context.unfinishedTaskCount} 个未完成任务、${context.dueMistakeCount} 道到期错题。`
    drafts.push(createAgentActionDraft({ sessionId, intent, tool: 'createPlanTask', title: '30 分钟 Agent 学习路线', description: '生成一组可加入今日计划的短任务。', payload: { minutes: 30, steps: ['知识点', '背诵', '到期错题', '小测', '复盘'] }, role: 'PlannerAgent' }))
    recommendations.push(recommendation('go-plan', '查看今日计划', '把建议落到今天的任务里。', 'plan', undefined, '/plan'))
  } else if (intent === 'mistake') {
    message = `我会先把错题当成诊断线索：看题干、错误选项、关联知识点，再判断是概念混淆、审题偏差还是记忆不牢。当前有 ${context.dueMistakeCount} 道到期错题。`
    drafts.push(createAgentActionDraft({ sessionId, intent, tool: 'reviewMistake', title: '错题复盘草稿', description: '生成错因分析和复习建议，确认后可写入笔记或错题备注。', payload: { source: input }, role: 'MistakeCoachAgent' }))
    recommendations.push(recommendation('go-mistakes', '打开错题本', '从到期错题开始复盘。', 'mistake', undefined, '/mistakes'))
  } else if (intent === 'classify') {
    message = `我看到还有 ${context.pendingClassificationCount} 项内容没有稳定归入科目。先把它们归类，后续计划、统计和背诵才会更准。`
    recommendations.push(recommendation('go-classify', '去待归类中心', '归类需要明确目标内容和科目，进入工作区后再生成可执行草稿。', 'classify', undefined, '/classify'))
  } else if (intent === 'recite') {
    message = `我会把材料压缩成“定义—关键词—易混点—答题句式”的背诵结构。当前背诵包已有 ${context.reciteCount} 个条目。`
    drafts.push(createAgentActionDraft({ sessionId, intent, tool: 'createReciteItem', title: '背诵项草稿', description: '把当前问题压缩成可速背条目。', payload: { title: input.slice(0, 24) || 'Agent 背诵项', content: input }, role: 'ReciteAgent' }))
    recommendations.push(recommendation('go-recite', '进入背诵包', '查看和复习背诵项。', 'recite', undefined, '/recite'))
  } else if (intent === 'note') {
    message = `我会先生成可编辑笔记草稿，不覆盖你已有内容。当前已有 ${context.noteCount} 篇笔记。`
    drafts.push(createAgentActionDraft({ sessionId, intent, tool: 'createNote', title: 'Agent 笔记草稿', description: '把输入整理成标题、正文和复习建议。', payload: { title: input.slice(0, 24) || 'Agent 整理笔记', content: input }, role: 'NoteAgent' }))
    recommendations.push(recommendation('go-notes', '打开笔记中心', '继续编辑和归档笔记。', 'note', undefined, '/notes'))
  } else {
    message = localAnswerForQuestion(input, context)
    drafts.push(createQuestionStudyCardDraft({ sessionId, question: input, answer: message, context }))
    recommendations.push(recommendation('go-explore', '进入探索工作台', '继续分支和沉淀卡片。', 'explore', undefined, '/explore'))
  }

  recommendations.push(recommendation('today', '今日最优先', `未完成任务 ${context.unfinishedTaskCount} 个，到期错题 ${context.dueMistakeCount} 道。`, 'plan', undefined, '/'))
  const evidencedDrafts = drafts.map((draft) => ({ ...draft, evidence: draft.evidence ?? context.evidence.slice(0, 3) }))
  return { message, intent: intent === 'unknown' ? 'explore' : intent, recommendations, actionDrafts: evidencedDrafts, followUpQuestions: [] }
}

export function createAgentRunForDraft(draft: AgentActionDraft, input: string, contextSummary: string): AgentRun {
  const now = new Date().toISOString()
  return {
    id: uid('agent-run'), sessionId: draft.sessionId, input, intent: draft.intent, contextSummary, evidence: draft.evidence ?? [], draftIds: [draft.id], status: 'waiting_confirmation',
    phaseHistory: [
      { status: 'observing', at: now, message: '读取当前工作区内容。' },
      { status: 'retrieving', at: now, message: '关联学习证据。' },
      { status: 'deciding', at: now, message: '选择可执行学习工具。' },
      { status: 'drafting', at: now, message: '生成可确认草稿。' },
      { status: 'waiting_confirmation', at: now, message: '等待用户确认。' },
    ],
    recommendationIds: [], toolNames: [draft.tool], createdAt: now,
  }
}
export function applyAgentActionDraft(draft: AgentActionDraft) {
  return { ...draft, status: 'applied' as const, updatedAt: new Date().toISOString() }
}

export function createAgentPlanTasks(date: string): Array<Omit<DailyTask, 'id' | 'date'>> {
  const tasks: Array<Omit<DailyTask, 'id' | 'date'>> = [
    { type: 'learn', title: 'Agent：5 分钟看一个核心知识点', minutes: 5, targetId: 'agent-learn', completed: false, slot: 'morning' },
    { type: 'recite', title: 'Agent：8 分钟背诵包复盘', minutes: 8, targetId: 'agent-recite', completed: false, slot: 'morning' },
    { type: 'review', title: 'Agent：10 分钟到期错题', minutes: 10, targetId: 'due', completed: false, slot: 'morning' },
    { type: 'practice', title: 'Agent：5 分钟小测', minutes: 5, targetId: 'agent-practice', completed: false, slot: 'morning' },
    { type: 'note', title: 'Agent：2 分钟复盘记录', minutes: 2, targetId: 'agent-note', completed: false, slot: 'morning' },
  ]
  return tasks.map((task, index) => ({ ...task, targetId: `${task.targetId}-${date}-${index}` }))
}




