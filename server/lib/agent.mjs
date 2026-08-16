import { HttpError, agentUid } from './helpers.mjs'
import { activeProviderForTask, callModel, extractJson, providerPresets, publicProvider, resolvedProviders, saveProvider } from './provider.mjs'
import { readConnectors } from './connector.mjs'

export function detectAgentIntentServer(input = '') {
  const text = String(input || '').toLowerCase()
  if (/计划|安排|路线|今天学|30分钟|日程|先做什么/.test(text)) return 'plan'
  if (/错题|复盘|错误|做错|why|为什么错/.test(text)) return 'mistake'
  if (/归类|分类|归类中心|待归类/.test(text)) return 'classify'
  if (/背诵|背|记忆|口诀|recite/.test(text)) return 'recite'
  if (/笔记|整理|大纲|思维导图|note/.test(text)) return 'note'
  return 'explore'
}

export function serverRecommendation(id, label, description, intent, tool, href) {
  return { id: id + '-' + Date.now(), label, description, intent, tool: tool || null, href: href || '' }
}

export function createServerAgentDraft({ sessionId, intent, tool, title, description, payload, role = 'StudyOrchestratorAgent' }) {
  return { id: agentUid('server-draft'), sessionId, role, intent, tool, title, description, payload, status: 'draft', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
}

function localAgentMessage(input, context, intent) {
  const name = context?.candidateName || '考研同学'
  if (intent === 'plan') return name + '，我建议先做一个 30 分钟闭环：5 分钟看知识点，5 分钟背诵，10 分钟处理到期错题，8 分钟小测，最后 2 分钟复盘。当前未完成任务 ' + (context?.unfinishedTaskCount ?? 0) + ' 个，到期错题 ' + (context?.dueMistakeCount ?? 0) + ' 道。'
  if (intent === 'mistake') return '我会把错题当成诊断线索：先定位题干关键词和错误选项，再判断是概念混淆、审题偏差还是记忆不牢。建议先选一道最近错题进入详情复盘。'
  if (intent === 'classify') return '我看到待归类内容会影响计划、统计和背诵推荐。建议先进入待归类中心，把资料/题目/笔记归到科目和模块。当前待归类 ' + (context?.pendingClassificationCount ?? 0) + ' 项。'
  if (intent === 'recite') return '我会把内容压缩成"定义—关键词—易混点—答题句式"的背诵结构，先形成草稿，确认后加入背诵包。'
  if (intent === 'note') return '我会先生成可编辑笔记草稿：标题、正文要点、复习建议分开，不覆盖你原来的内容。'
  const evidence = Array.isArray(context?.evidence) ? context.evidence.slice(0, 3) : []
  const focus = Array.isArray(context?.recentFocus) && context.recentFocus.length ? context.recentFocus.join('\u3001') : (context?.examCode || '312') + ' \u79d1\u76ee\u4f53\u7cfb'
  if (evidence.length) {
    const basis = evidence.map((item, index) => (index + 1) + '. ' + (item.title || item.summary || item.kind || '\u5b66\u4e60\u8bc1\u636e')).join('\uff1b')
    return '\u6211\u5148\u57fa\u4e8e\u4f60\u672c\u5730\u5df2\u6709\u7684\u5b66\u4e60\u8bc1\u636e\u56de\u7b54\uff1a' + basis + '\n\n\u4f60\u95ee\u7684\u662f\uff1a"' + input + '"?\u8bf7\u628a\u5b83\u538b\u7f29\u6210\u4e00\u5f20\u5361\u7247\uff1a\u6b63\u9762\u5199\u95ee\u9898\uff0c\u80cc\u9762\u5199\u6838\u5fc3\u7b54\u6848\uff0c\u518d\u52a0 1 \u4e2a\u6613\u6df7\u70b9\u548c 1 \u4e2a\u51fa\u9898\u9677\u9631\u3002\n\n\u5982\u679c\u9700\u8981\u66f4\u51c6\u786e\u7684\u6559\u6750\u8868\u8ff0\uff0c\u8bf7\u7ee7\u7eed\u8865\u5145\u8bfe\u672c\u622a\u56fe\u6216\u7b14\u8bb0\u6765\u6e90\u3002'
  }
  return '\u6211\u6682\u65f6\u6ca1\u6709\u627e\u5230\u548c\u8fd9\u4e2a\u95ee\u9898\u76f4\u63a5\u5173\u8054\u7684\u672c\u5730\u5b66\u4e60\u8bc1\u636e\u3002\n\n\u5df2\u6309\u201c\u5f85\u6838\u9a8c\u7684\u5b66\u4e60\u5361\u7247\u201d\u5904\u7406\u4f60\u7684\u95ee\u9898\uff1a"' + input + '"?\u5efa\u8bae\u4f60\u5728 ' + focus + ' \u91cc\u8865\u4e0a\u6559\u6750\u6216\u8bfe\u7a0b\u4f9d\u636e\uff0c\u518d\u8ba9 Agent \u628a\u5b83\u8f6c\u6210\u53ef\u80cc\u8bf5\u7684\u6b63\u53cd\u9762\u5361\u7247\u3002'
}

export function localAgentReply(input, context = {}, sessionId = 'agent-server') {
  const intent = detectAgentIntentServer(input)
  const message = localAgentMessage(input, context, intent)
  const drafts = []
  const recommendations = []
  if (intent === 'plan') {
    drafts.push(createServerAgentDraft({ sessionId, intent, tool: 'createPlanTask', title: '30 分钟 Agent 学习路线', description: '生成一组可加入今日计划的短任务。', payload: { minutes: 30, steps: ['知识点', '背诵', '到期错题', '小测', '复盘'] }, role: 'PlannerAgent' }))
    recommendations.push(serverRecommendation('go-plan', '查看今日计划', '把建议落到今天的任务里。', 'plan', undefined, '/plan'))
  } else if (intent === 'mistake') {
    drafts.push(createServerAgentDraft({ sessionId, intent, tool: 'reviewMistake', title: '错题复盘草稿', description: '生成错因分析和复习建议，确认后可写入笔记或错题备注。', payload: { source: input }, role: 'MistakeCoachAgent' }))
    recommendations.push(serverRecommendation('go-mistakes', '打开错题本', '从到期错题开始复盘。', 'mistake', undefined, '/mistakes'))
  } else if (intent === 'classify') {
    drafts.push(createServerAgentDraft({ sessionId, intent, tool: 'classifyContent', title: '待归类处理建议', description: '建议进入待归类中心批量指定科目、模块和知识点。', payload: { pendingCount: context?.pendingClassificationCount ?? 0 }, role: 'ClassifyAgent' }))
    recommendations.push(serverRecommendation('go-classify', '去待归类中心', '批量处理未归类内容。', 'classify', undefined, '/classify'))
  } else if (intent === 'recite') {
    drafts.push(createServerAgentDraft({ sessionId, intent, tool: 'createReciteItem', title: String(input).slice(0, 24) || 'Agent 背诵项', description: '把当前问题压缩成可速背条目。', payload: { title: String(input).slice(0, 24) || 'Agent 背诵项', content: input }, role: 'ReciteAgent' }))
    recommendations.push(serverRecommendation('go-recite', '进入背诵包', '查看和复习背诵项。', 'recite', undefined, '/recite'))
  } else if (intent === 'note') {
    drafts.push(createServerAgentDraft({ sessionId, intent, tool: 'createNote', title: 'Agent 笔记草稿', description: '把输入整理成标题、正文和复习建议。', payload: { title: String(input).slice(0, 24) || 'Agent 整理笔记', content: input }, role: 'NoteAgent' }))
    recommendations.push(serverRecommendation('go-notes', '打开笔记中心', '继续编辑和归档笔记。', 'note', undefined, '/notes'))
  } else {
    const title = String(input).replace(/\s+/g, ' ').trim().slice(0, 36) || 'Agent 学习卡片'
    const reviewAdvice = '复习时先用一句话复述定义，再写出 1 个易混点和 1 个出题陷阱。'
    drafts.push(createServerAgentDraft({ sessionId, intent: 'explore', tool: 'createStudyCard', title, description: '由本次 Agent 提问生成学习卡片，确认后进入探索卡片库。', payload: { title, question: input, answer: message, reviewAdvice, content: '问题：' + input + '\n\nAgent 解释：' + message + '\n\n复习建议：' + reviewAdvice, examCode: context?.examCode || '312' }, role: 'ExploreAgent' }))
    recommendations.push(serverRecommendation('go-explore', '进入探索工作区', '继续分支和沉淀卡片。', 'explore', undefined, '/explore'))
  }
  recommendations.push(serverRecommendation('today', '今日最优先', '未完成任务 ' + (context?.unfinishedTaskCount ?? 0) + ' 个，到期错题 ' + (context?.dueMistakeCount ?? 0) + ' 道。', 'plan', undefined, '/'))
  return { message, intent, recommendations, actionDrafts: drafts, followUpQuestions: [] }
}

function taskForAgentIntent(intent) {
  return intent === 'mistake' ? 'mistakeAnalysis' : intent === 'note' ? 'noteIntegration' : intent === 'recite' ? 'quickExplain' : intent === 'plan' ? 'quickExplain' : 'deepExplore'
}

export function captureFallback(rawText, reason) {
  const lines = String(rawText || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const options = []
  let stem = ''
  let answer
  for (const line of lines) {
    const option = line.match(/^([A-D])[\.、．:)）\s]+(.+)$/i)
    if (option) options.push(option[2].trim())
    else if (!stem && !/^(答案|正确答案|解析)[:：]/.test(line)) stem = line.replace(/^题干[:：]?/, '')
    const answerMatch = line.match(/^(?:答案|正确答案)[:：]?\s*([A-D])/i)
    if (answerMatch) answer = answerMatch[1].toUpperCase().charCodeAt(0) - 65
  }
  const question = stem && options.length === 4 ? [{ stem, options, answer, explanation: lines.find((line) => /^解析[:：]/.test(line))?.replace(/^解析[:：]/, '') || '' }] : []
  return { kind: question.length ? 'question' : 'uncertain', title: stem || lines[0] || '待处理 Explore 内容', summary: '', integratedNote: '', questions: question, confidence: question.length ? .55 : 0, reason }
}

function validateCaptureResult(value, input) {
  const raw = value && typeof value === 'object' ? value : {}
  const ids = (key) => new Set(Array.isArray(input[key]) ? input[key].map((item) => String(item?.id || '')) : [])
  const subjectIds = ids('subjects')
  const chapterIds = ids('chapters')
  const knowledgePointIds = ids('knowledgePoints')
  const kind = ['note', 'question', 'mixed', 'uncertain'].includes(raw.kind) ? raw.kind : 'uncertain'
  const questions = Array.isArray(raw.questions) ? raw.questions.slice(0, 20).flatMap((item) => {
    if (!item || typeof item !== 'object' || !String(item.stem || '').trim()) return []
    const options = Array.isArray(item.options) ? item.options.map((option) => String(option).trim()).filter(Boolean).slice(0, 4) : []
    const answer = typeof item.answer === 'number' ? item.answer : typeof item.answer === 'string' && /^[A-D]$/i.test(item.answer) ? item.answer.toUpperCase().charCodeAt(0) - 65 : undefined
    return [{ stem: String(item.stem).trim().slice(0, 500), options, answer, explanation: String(item.explanation || '').trim().slice(0, 2000), difficulty: ['基础', '进阶', '挑战'].includes(item.difficulty) ? item.difficulty : '基础', frequency: ['高频', '常考', '常规', '了解'].includes(item.frequency) ? item.frequency : '了解' }]
  }) : []
  return { kind, title: String(raw.title || '').trim().slice(0, 80) || 'Explore 自动归档', summary: String(raw.summary || '').trim().slice(0, 500), integratedNote: String(raw.integratedNote || '').trim().slice(0, 12_000), questions, subjectId: subjectIds.has(String(raw.subjectId || '')) ? raw.subjectId : undefined, chapterId: chapterIds.has(String(raw.chapterId || '')) ? raw.chapterId : undefined, knowledgePointId: knowledgePointIds.has(String(raw.knowledgePointId || '')) ? raw.knowledgePointId : undefined, confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0)), reason: String(raw.reason || '').trim().slice(0, 500) || undefined }
}

export async function analyzeCapture(input) {
  const rawText = String(input.rawText || '').trim()
  if (!rawText) throw new HttpError('请粘贴需要归档的内容')
  if (rawText.length > 48_000) throw new HttpError('一次最多分析 48,000 个字符')
  try {
    const provider = await activeProviderForTask('noteIntegration', input.providerId)
    const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研资料归档 Agent。只返回 JSON：kind(note|question|mixed|uncertain), title, summary, integratedNote, questions[{stem,options,answer,explanation,difficulty,frequency}], subjectId, chapterId, knowledgePointId, confidence(0-1), reason。只能从用户给出的 subjects、chapters、knowledgePoints 的 id 中选择；没有可靠匹配时留空并将 kind 设为 uncertain。题目不完整时也保留题干和已有选项，但不要编造正确答案。' }, { role: 'user', content: '考试体系：' + (input.examCode || '312') + '\n科目：' + JSON.stringify(input.subjects || []).slice(0, 5000) + '\n模块：' + JSON.stringify(input.chapters || []).slice(0, 7000) + '\n知识点：' + JSON.stringify(input.knowledgePoints || []).slice(0, 7000) + '\n\n待归档原文：\n' + rawText }], { response_format: { type: 'json_object' }, max_tokens: 2200, timeoutMs: 25_000 })
    const analyzed = validateCaptureResult(extractJson(data.choices?.[0]?.message?.content), input)
    const deterministic = captureFallback(rawText, '')
    if (deterministic.kind === 'question' && (analyzed.kind === 'uncertain' || analyzed.confidence < .55)) return { ...deterministic, subjectId: analyzed.subjectId, chapterId: analyzed.chapterId, knowledgePointId: analyzed.knowledgePointId, confidence: .6, reason: '已通过本地题目结构校验。' }
    return analyzed
  } catch (error) {
    return captureFallback(rawText, error instanceof Error ? error.message : '模型暂不可用')
  }
}

export async function agentChat(input) {
  const prompt = String(input.input || input.message || '').trim()
  if (!prompt) throw new HttpError('请输入要询问 Agent 的内容')
  const context = input.context && typeof input.context === 'object' ? input.context : {}
  const sessionId = typeof input.sessionId === 'string' && input.sessionId.trim() ? input.sessionId.trim() : 'agent-server'
  const fallback = localAgentReply(prompt, context, sessionId)
  try {
    const provider = await activeProviderForTask(taskForAgentIntent(fallback.intent), input.providerId)
    const chatProvider = provider.provider === 'zhipu' && /^glm-4\.5v(?:$|-)/i.test(provider.model) ? { ...provider, model: 'glm-4-flash-250414' } : provider
    const data = await callModel(chatProvider, [
      { role: 'system', content: '你是心理学考研学习 Agent。请直接给出准确、结构清晰的中文答案，不展示思考过程，面向 312/347 备考。先回答用户的具体问题，再补充易混点、考查方式和复习建议。只把输入中的学习上下文和 evidence 视为已关联依据；若问题超出这些依据，明确标记为"模型知识，建议结合教材核验"。不要承诺已写入数据；所有写入都必须作为草稿由用户确认。' },
      { role: 'user', content: '用户问题：' + prompt + '\n\n学习上下文：' + JSON.stringify(context).slice(0, 3000) },
    ], { max_tokens: 1200, temperature: 0.2, timeoutMs: 25_000 })
    const content = String(data.choices?.[0]?.message?.content || '').trim()
    if (!content) return { ...fallback, localFallback: true, fallbackReason: data.choices?.[0]?.finish_reason === 'length' ? '模型输出额度不足，没有生成正文。' : '模型没有返回正文。' }
    return { ...fallback, message: content, localFallback: false }
  } catch (error) { return { ...fallback, localFallback: true, fallbackReason: error instanceof Error ? error.message : '模型调用失败。' } }
}

export async function agentPlan(input) {
  const context = input.context && typeof input.context === 'object' ? input.context : {}
  return localAgentReply('我今天只有 30 分钟，帮我安排学习路线', context, input.sessionId || 'agent-server')
}

export async function agentTool(input) {
  const context = input.context && typeof input.context === 'object' ? input.context : {}
  const prompt = String(input.input || input.prompt || input.tool || '生成 Agent 行动草稿')
  return localAgentReply(prompt, context, input.sessionId || 'agent-server')
}

export async function summarizeAgentContext(input) {
  const context = input.context && typeof input.context === 'object' ? input.context : input
  return {
    message: '当前未完成任务 ' + (context?.unfinishedTaskCount ?? 0) + ' 个，到期错题 ' + (context?.dueMistakeCount ?? 0) + ' 道，待归类 ' + (context?.pendingClassificationCount ?? 0) + ' 项。建议先处理最影响闭环的事项：到期错题、待归类内容、背诵复盘。',
    context,
    recommendations: [
      serverRecommendation('go-agent', '问学习 Agent', '用对话生成下一步行动草稿。', 'explore', undefined, '/agent'),
      serverRecommendation('go-plan', '执行今日计划', '先完成一个 30 分钟小闭环。', 'plan', undefined, '/plan'),
    ],
  }
}

export async function health() {
  const [providers, connectors] = await Promise.all([resolvedProviders(), readConnectors()])
  return { ok: true, frontendPort: 5173, apiPort: Number(process.env.PORT || 8787), providersConfigured: providers.filter((provider) => provider.apiKey).length, connectorsConfigured: connectors.filter((connector) => connector.connected).length, timestamp: new Date().toISOString() }
}