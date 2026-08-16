import { addActivity } from './actions'
import { createAgentPlanTasks } from './agent'
import { createEdge, createSession, createStudyCard, EXPLORATION_QUESTION_SET_ID, generatedQuestionFromCard } from './explore'
import { createReciteItem, defaultRecitePack, DEFAULT_RECITE_PACK_ID, reciteItemFromCard } from './recite'
import { subjectForChapter } from './subjects'
import { explorationEdgeDb, explorationNodeDb, explorationSessionDb, noteDb, questionSetDb, reciteItemDb, recitePackDb, studyCardDb } from '../indexedDb'
import type { AgentActionDraft, ExplorationEdge, ExplorationNode, LearningAssetLink, Note, Question, QuestionSet, ReciteItem, StorageState, StudyCard, StudyCardSourceType, ToolMutationPlan } from '../types'

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function textPayload(draft: AgentActionDraft, key: string) {
  const value = draft.payload[key]
  return typeof value === 'string' ? value.trim() : ''
}

function asEntry(store: string, value: unknown) {
  return { store, value: value as Record<string, unknown> }
}

function textArrayPayload(draft: AgentActionDraft, key: string) {
  const value = draft.payload[key]
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : []
}

function sourceTypePayload(draft: AgentActionDraft): StudyCardSourceType {
  const value = textPayload(draft, 'sourceType')
  return ['prompt', 'knowledge', 'mistake', 'archive', 'note', 'institution', 'ai'].includes(value) ? value as StudyCardSourceType : 'prompt'
}

function relationPayload(draft: AgentActionDraft): ExplorationEdge['relation'] {
  const value = textPayload(draft, 'relation')
  return ['drilldown', 'diverge', 'compare', 'summarize', 'practice', 'custom', 'deepen', 'example', 'compress', 'mnemonic', 'question'].includes(value) ? value as ExplorationEdge['relation'] : 'custom'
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
  return explicit ? explicit.toUpperCase().charCodeAt(0) - 65 : undefined
}

function genericQuestion(draft: AgentActionDraft): Question {
  const raw = textPayload(draft, 'rawText') || textPayload(draft, 'content') || draft.description
  const optionsPayload = Array.isArray(draft.payload.options) ? draft.payload.options.map(String).map((item) => item.trim()).filter(Boolean).slice(0, 4) : []
  const options = optionsPayload.length ? optionsPayload : parseOptions(raw)
  const payloadAnswer = Number(draft.payload.answer)
  const parsedAnswer = Number.isInteger(payloadAnswer) ? payloadAnswer : parseAnswer(raw)
  const practiceReady = options.length === 4 && typeof parsedAnswer === 'number' && parsedAnswer >= 0 && parsedAnswer < 4
  const stem = textPayload(draft, 'questionStem') || raw.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || draft.title
  return {
    id: uid('agent-question'),
    subjectId: textPayload(draft, 'subjectId') || undefined,
    chapterId: textPayload(draft, 'chapterId') || 'pending-classification',
    knowledgePointId: textPayload(draft, 'knowledgePointId') || 'pending-classification',
    type: 'single',
    stem: stem.replace(/^题干[:：]?/, '').slice(0, 240),
    options: practiceReady ? options : ['待补充选项 A', '待补充选项 B', '待补充选项 C', '待补充选项 D'],
    answer: practiceReady ? parsedAnswer : 0,
    explanation: textPayload(draft, 'explanation') || raw,
    tags: ['Agent生成', practiceReady ? '可练习' : '待补全'],
    difficulty: '基础',
    frequency: '了解',
    sourceType: '用户录入',
    questionSetId: 'agent-generated-questions',
    generatedFromCardId: textPayload(draft, 'generatedFromCardId') || textPayload(draft, 'sourceCardId') || undefined,
    practiceReady,
  }
}

function createNoteFromDraft(draft: AgentActionDraft, state: StorageState): Note {
  const now = new Date().toISOString()
  const chapterId = textPayload(draft, 'chapterId') || undefined
  const isMistake = draft.tool === 'reviewMistake'
  const content = isMistake
    ? `${String(draft.payload.source || draft.description)}\n\n复盘建议：先定位错误类型，再回到对应知识点做一次对比复述。`
    : String(draft.payload.content || draft.description)
  return {
    id: uid(isMistake ? 'mistake-review-note' : 'agent-note'),
    title: String(draft.payload.title || draft.title),
    examCode: state.settings?.examCode ?? '312',
    subjectId: textPayload(draft, 'subjectId') || subjectForChapter(chapterId),
    chapterId,
    knowledgePointIds: textPayload(draft, 'knowledgePointId') ? [textPayload(draft, 'knowledgePointId')] : [],
    mistakeQuestionId: textPayload(draft, 'questionId') || undefined,
    tags: Array.from(new Set(['Agent', ...(isMistake ? ['错题复盘'] : [])])),
    blocks: [{ id: uid('block'), type: 'paragraph', content }],
    sourceLinks: textPayload(draft, 'sourceUrl') ? [{ provider: 'link', url: textPayload(draft, 'sourceUrl'), title: '外部来源' }] : [],
    syncStatus: 'local',
    reviewStatus: 'new',
    createdAt: now,
    updatedAt: now,
  }
}

function assetLink(sourceType: LearningAssetLink['sourceType'], sourceId: string, targetType: LearningAssetLink['targetType'], targetId: string, relation: LearningAssetLink['relation']): LearningAssetLink {
  return { id: uid('asset-link'), sourceType, sourceId, targetType, targetId, relation, createdAt: new Date().toISOString() }
}

async function classificationPlan(draft: AgentActionDraft): Promise<ToolMutationPlan> {
  const targetType = textPayload(draft, 'targetType')
  const targetId = textPayload(draft, 'targetId')
  const subjectId = textPayload(draft, 'subjectId')
  const chapterId = textPayload(draft, 'chapterId') || undefined
  const knowledgePointId = textPayload(draft, 'knowledgePointId') || undefined
  if (targetType === 'note') {
    const item = (await noteDb.list()).find((note) => note.id === targetId)
    if (!item) throw new Error('找不到需要归类的笔记。')
    const next = { ...item, subjectId, chapterId, knowledgePointIds: knowledgePointId ? [knowledgePointId] : item.knowledgePointIds, updatedAt: new Date().toISOString() }
    return { puts: [asEntry('notes', next)], message: '已完成笔记归类。', assetIds: [item.id], changes: [{ domain: 'classification', assetIds: [item.id] }] }
  }
  if (targetType === 'studyCard') {
    const item = (await studyCardDb.list()).find((card) => card.id === targetId)
    if (!item) throw new Error('找不到需要归类的学习卡片。')
    const next = { ...item, subjectId, chapterId, knowledgePointIds: knowledgePointId ? [knowledgePointId] : item.knowledgePointIds, updatedAt: new Date().toISOString() }
    return { puts: [asEntry('studyCards', next)], message: '已完成学习卡片归类。', assetIds: [item.id], changes: [{ domain: 'classification', assetIds: [item.id] }] }
  }
  if (targetType === 'reciteItem') {
    const item = (await reciteItemDb.list()).find((entry) => entry.id === targetId)
    if (!item) throw new Error('找不到需要归类的背诵项。')
    const next = { ...item, subjectId, chapterId, updatedAt: new Date().toISOString() }
    return { puts: [asEntry('reciteItems', next)], message: '已完成背诵项归类。', assetIds: [item.id], changes: [{ domain: 'classification', assetIds: [item.id] }] }
  }
  if (targetType === 'question') {
    const sets = await questionSetDb.list()
    const set = sets.find((entry) => entry.questions.some((question) => question.id === targetId))
    if (!set) throw new Error('找不到需要归类的题目。')
    const next: QuestionSet = { ...set, questions: set.questions.map((question) => question.id === targetId ? { ...question, subjectId, chapterId: chapterId || question.chapterId, knowledgePointId: knowledgePointId || question.knowledgePointId } : question) }
    return { puts: [asEntry('questionSets', next)], message: '已完成题目归类。', assetIds: [targetId], changes: [{ domain: 'classification', assetIds: [targetId] }] }
  }
  throw new Error('归类草稿缺少可写回的内容类型。')
}

export async function buildToolMutationPlan(draft: AgentActionDraft, state: StorageState, today: string): Promise<ToolMutationPlan> {
  if (draft.tool === 'createStudyCard') {
    const chapterId = textPayload(draft, 'chapterId') || undefined
    const question = textPayload(draft, 'question')
    const answer = textPayload(draft, 'answer')
    const advice = textPayload(draft, 'reviewAdvice')
    const fallback = [question && `Question: ${question}`, answer && `Answer: ${answer}`, advice && `Review advice: ${advice}`].filter(Boolean).join('\n\n')
    const knowledgePointId = textPayload(draft, 'knowledgePointId')
    const sourceMessageId = textPayload(draft, 'sourceMessageId')
    const upstreamCardId = textPayload(draft, 'upstreamCardId') || undefined
    const card = createStudyCard({
      title: String(draft.payload.title || draft.title),
      content: String(draft.payload.content || fallback || draft.description),
      front: textPayload(draft, 'front') || (question ? `\u8bf7\u56de\u7b54\uff1a${question}` : undefined),
      back: textPayload(draft, 'back') || textPayload(draft, 'answer') || undefined,
      hint: textPayload(draft, 'hint') || undefined,
      keywords: textArrayPayload(draft, 'keywords'),
      confusingPoints: textArrayPayload(draft, 'confusingPoints'),
      examTrap: textPayload(draft, 'examTrap') || undefined,
      mnemonic: textPayload(draft, 'mnemonic') || undefined,
      sourceType: sourceTypePayload(draft),
      sourceId: sourceMessageId || textPayload(draft, 'sourceId') || upstreamCardId || undefined,
      examCode: state.settings?.examCode ?? '312',
      subjectId: textPayload(draft, 'subjectId') || subjectForChapter(chapterId),
      chapterId,
      knowledgePointIds: knowledgePointId ? [knowledgePointId] : [],
      tags: Array.from(new Set(['Agent', ...textArrayPayload(draft, 'tags')])),
      contextSummary: textPayload(draft, 'contextSummary') || (question ? '\u6765\u81ea\u5b66\u4e60 Agent \u63d0\u95ee' : undefined),
      upstreamCardId,
      selectionSourceId: textPayload(draft, 'selectionSourceId') || undefined,
    })

    const puts = [asEntry('studyCards', card)]
    const assetIds = [card.id]
    if (upstreamCardId) {
      const [sessions, nodes] = await Promise.all([explorationSessionDb.list(), explorationNodeDb.list()])
      const parentNode = nodes.find((node) => node.cardId === upstreamCardId)
      const session = parentNode ? sessions.find((item) => item.id === parentNode.sessionId) : undefined
      if (parentNode && session) {
        const childNode: ExplorationNode = { id: uid('node'), sessionId: session.id, cardId: card.id, parentNodeId: parentNode.id, title: card.title, createdAt: new Date().toISOString() }
        const edge = createEdge(session.id, parentNode.id, childNode, relationPayload(draft))
        puts.push(asEntry('explorationSessions', { ...session, updatedAt: new Date().toISOString() }))
        puts.push(asEntry('explorationNodes', childNode))
        puts.push(asEntry('explorationEdges', edge))
        assetIds.push(session.id, childNode.id, edge.id)
      } else {
        const created = createSession(card)
        puts.push(asEntry('explorationSessions', created.session), asEntry('explorationNodes', created.node))
        assetIds.push(created.session.id, created.node.id)
      }
    } else {
      const created = createSession(card)
      puts.push(asEntry('explorationSessions', created.session), asEntry('explorationNodes', created.node))
      assetIds.push(created.session.id, created.node.id)
    }
    return { puts, message: '\u5df2\u521b\u5efa\u5b66\u4e60\u5361\u7247\u3002', assetIds, changes: [{ domain: 'card', assetIds: [card.id] }] }
  }

  if (draft.tool === 'createNote' || draft.tool === 'reviewMistake' || draft.tool === 'summarizeContext') {
    const note = createNoteFromDraft(draft, state)
    return { puts: [asEntry('notes', note)], message: draft.tool === 'reviewMistake' ? '已把错题复盘保存为笔记。' : '已创建笔记。', assetIds: [note.id], changes: [{ domain: 'note', assetIds: [note.id] }] }
  }

  if (draft.tool === 'createQuestion') {
    const sourceCardId = textPayload(draft, 'generatedFromCardId') || textPayload(draft, 'sourceCardId')
    const sourceCard = sourceCardId ? (await studyCardDb.list()).find((card) => card.id === sourceCardId) : undefined
    const hasQuestionPayload = Boolean(textPayload(draft, 'questionStem') || textPayload(draft, 'rawText') || textArrayPayload(draft, 'options').length)
    const question = hasQuestionPayload ? genericQuestion(draft) : sourceCard ? generatedQuestionFromCard(sourceCard) : genericQuestion(draft)
    const enrichedQuestion: Question = {
      ...question,
      id: question.id.startsWith('explore-q-') ? question.id : uid('agent-question'),
      subjectId: question.subjectId || sourceCard?.subjectId,
      chapterId: question.chapterId || sourceCard?.chapterId || 'pending-classification',
      knowledgePointId: question.knowledgePointId || sourceCard?.knowledgePointIds[0] || 'pending-classification',
      generatedFromCardId: sourceCard?.id || question.generatedFromCardId,
    }
    const setId = sourceCard ? EXPLORATION_QUESTION_SET_ID : enrichedQuestion.questionSetId || 'agent-generated-questions'
    const sets = await questionSetDb.list()
    const existing = sets.find((set) => set.id === setId)
    const nextQuestion = { ...enrichedQuestion, questionSetId: setId }
    const nextSet: QuestionSet = existing
      ? { ...existing, questions: [...existing.questions.filter((item) => item.id !== nextQuestion.id), nextQuestion] }
      : { id: setId, name: sourceCard ? '\u63a2\u7d22\u5361\u7247\u751f\u6210\u7ec3\u4e60' : 'Agent \u751f\u6210\u9898\u76ee', sourceFileName: '\u5b66\u4e60 Agent', createdAt: new Date().toISOString(), questions: [nextQuestion] }
    const links = sourceCard ? [assetLink('studyCard', sourceCard.id, 'questionSet', nextSet.id, 'practice_for')] : []
    const puts = [asEntry('questionSets', nextSet)]
    if (sourceCard) puts.push(asEntry('studyCards', { ...sourceCard, generatedQuestionIds: Array.from(new Set([...(sourceCard.generatedQuestionIds ?? []), nextQuestion.id])), updatedAt: new Date().toISOString() }))
    return { puts, message: nextQuestion.practiceReady ? '\u5df2\u751f\u6210\u7ec3\u4e60\u9898\uff0c\u53ef\u8fdb\u5165\u9898\u5e93\u4f5c\u7b54\u3002' : '\u5df2\u4fdd\u5b58\u4e3a\u5f85\u8865\u5168\u9898\u76ee\u3002', assetIds: [nextQuestion.id, nextSet.id], changes: [{ domain: 'question', assetIds: [nextQuestion.id] }], links }
  }

  if (draft.tool === 'createReciteItem') {
    const sourceCardId = textPayload(draft, 'sourceCardId')
    const sourceCard = sourceCardId ? (await studyCardDb.list()).find((card) => card.id === sourceCardId) : undefined
    const packs = await recitePackDb.list()
    const pack = packs.find((item) => item.id === DEFAULT_RECITE_PACK_ID) ?? defaultRecitePack(state.settings?.examCode ?? '312')
    const item: ReciteItem = sourceCard ? reciteItemFromCard(sourceCard) : createReciteItem({
      sourceType: 'selection', sourceId: draft.id, title: String(draft.payload.title || draft.title), content: String(draft.payload.content || draft.description), examCode: state.settings?.examCode ?? '312', subjectId: textPayload(draft, 'subjectId') || undefined, chapterId: textPayload(draft, 'chapterId') || undefined, tags: ['Agent'],
    })
    const puts = [asEntry('reciteItems', item)]
    if (!packs.some((entry) => entry.id === pack.id)) puts.unshift(asEntry('recitePacks', pack))
    const links = sourceCard ? [assetLink('studyCard', sourceCard.id, 'reciteItem', item.id, 'recite_of')] : []
    return { puts, message: '已加入背诵包。', assetIds: [item.id], changes: [{ domain: 'recite', assetIds: [item.id] }], links }
  }

  if (draft.tool === 'createPlanTask') {
    const plan = state.plans[today] ?? { date: today, generatedAt: new Date().toISOString(), budgetMinutes: state.settings?.dailyMinutes ?? 30, tasks: [] }
    const additions = createAgentPlanTasks(today).map((task, index) => ({ ...task, id: `${today}:agent:${index}`, date: today }))
    const nextState = addActivity({ ...state, plans: { ...state.plans, [today]: { ...plan, tasks: [...plan.tasks.filter((task) => !task.id.includes(':agent:')), ...additions] } } }, { date: today, type: 'note', minutes: 1 })
    return { puts: [], message: '已把 Agent 30 分钟路线加入今日计划。', assetIds: additions.map((item) => item.id), changes: [{ domain: 'plan', assetIds: additions.map((item) => item.id) }], nextState }
  }

  if (draft.tool === 'classifyContent') return classificationPlan(draft)
  throw new Error('这个 Agent 工具暂未提供可执行写入。')
}
