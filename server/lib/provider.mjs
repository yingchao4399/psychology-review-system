import { HttpError, configPath, assignmentPath, readJsonFile, writeJsonFile, mask, extractJson, send } from './helpers.mjs'

export { extractJson } from './helpers.mjs'

export const providerPresets = {
  kimi: { name: 'Kimi K3', baseUrl: 'https://api.moonshot.cn/v1', model: 'kimi-k3-thinking', capabilities: ['text', 'vision', 'json'] },
  zhipu: { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.5v', capabilities: ['text', 'vision', 'json'] },
  qwen: { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-plus', capabilities: ['text', 'vision', 'json'] },
  openai: { name: 'GPT / OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', capabilities: ['text', 'vision', 'json'] },
  custom: { name: '自定义兼容服务', baseUrl: '', model: '', capabilities: ['text', 'vision', 'json'] },
}

function envProvider() {
  if (!process.env.VISION_API_URL && !process.env.VISION_API_KEY && !process.env.VISION_MODEL) return null
  return {
    id: 'env-default',
    name: '环境变量模型',
    provider: 'custom',
    baseUrl: process.env.VISION_API_URL || '',
    model: process.env.VISION_MODEL || '',
    apiKey: process.env.VISION_API_KEY || '',
    capabilities: ['text', 'vision', 'json'],
    isDefault: true,
    source: 'environment',
  }
}

export function publicProvider(provider) {
  return {
    id: provider.id,
    name: provider.name,
    provider: provider.provider,
    baseUrl: provider.baseUrl,
    model: provider.model,
    capabilities: Array.isArray(provider.capabilities) ? provider.capabilities : ['text', 'vision', 'json'],
    isDefault: Boolean(provider.isDefault),
    configured: Boolean(provider.baseUrl && provider.model && provider.apiKey),
    hasApiKey: Boolean(provider.apiKey),
    keyMask: mask(provider.apiKey),
    source: provider.source || 'local',
  }
}

export async function publicLegacyConfig() {
  const providers = await resolvedProviders()
  const provider = providers.find((item) => item.isDefault) || providers[0]
  if (!provider) return { apiUrl: '', model: '', configured: false, hasApiKey: false, keyMask: '', source: 'none' }
  return { apiUrl: provider.baseUrl, model: provider.model, configured: Boolean(provider.baseUrl && provider.model && provider.apiKey), hasApiKey: Boolean(provider.apiKey), keyMask: mask(provider.apiKey), source: provider.source || 'local' }
}

export async function readProviderConfig() {
  const stored = await readJsonFile(configPath, {})
  if (Array.isArray(stored.providers)) return stored
  if (stored.apiUrl || stored.model || stored.apiKey) {
    return {
      providers: [{
        id: 'legacy-default', name: '旧版配置', provider: 'custom',
        baseUrl: stored.apiUrl || '', model: stored.model || '', apiKey: stored.apiKey || '',
        capabilities: ['text', 'vision', 'json'], isDefault: true, source: 'local',
      }],
    }
  }
  return { providers: [] }
}

export async function resolvedProviders() {
  const config = await readProviderConfig()
  const providers = [...config.providers]
  const env = envProvider()
  if (env && !providers.some((item) => item.id === env.id)) providers.push(env)
  if (!providers.some((item) => item.isDefault) && providers.length) providers[0].isDefault = true
  return providers
}

function validateProvider(input, existing = {}) {
  const providerType = ['kimi', 'zhipu', 'qwen', 'openai', 'custom'].includes(input.provider) ? input.provider : 'custom'
  const preset = providerPresets[providerType]
  const id = typeof input.id === 'string' && input.id ? input.id : 'provider-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
  const baseUrl = typeof input.baseUrl === 'string' ? input.baseUrl.trim() : preset.baseUrl
  const model = typeof input.model === 'string' ? input.model.trim() : preset.model
  const apiKey = typeof input.apiKey === 'string' && input.apiKey.trim() ? input.apiKey.trim() : existing.apiKey || ''
  if (!baseUrl) throw new HttpError('请输入 API 基础地址')
  let parsed
  try { parsed = new URL(baseUrl) } catch { throw new HttpError('API 地址格式无效') }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new HttpError('API 地址只支持 HTTP 或 HTTPS')
  if (!model) throw new HttpError('请输入模型名称')
  if (!apiKey) throw new HttpError('首次配置必须填写 API 密钥')
  if (apiKey.length < 6) throw new HttpError('API 密钥格式无效')
  return { id, name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : preset.name, provider: providerType, baseUrl, model, apiKey, capabilities: Array.isArray(input.capabilities) && input.capabilities.length ? input.capabilities.filter((item) => ['text', 'vision', 'json'].includes(item)) : preset.capabilities, isDefault: Boolean(input.isDefault), source: 'local' }
}

export async function saveProvider(input) {
  const config = await readProviderConfig()
  const existing = config.providers.find((item) => item.id === input.id)
  const next = validateProvider(input, existing)
  const providers = config.providers.filter((item) => item.id !== next.id)
  const shouldDefault = next.isDefault || !providers.some((item) => item.isDefault)
  providers.push({ ...next, isDefault: shouldDefault })
  const normalized = providers.map((item) => ({ ...item, isDefault: shouldDefault ? item.id === next.id : item.isDefault }))
  await writeJsonFile(configPath, { providers: normalized })
  return (await resolvedProviders()).map(publicProvider)
}

export async function deleteProvider(id) {
  const config = await readProviderConfig()
  const providers = config.providers.filter((item) => item.id !== id)
  if (providers.length && !providers.some((item) => item.isDefault)) providers[0].isDefault = true
  await writeJsonFile(configPath, { providers })
  return (await resolvedProviders()).map(publicProvider)
}

export async function setDefaultProvider(id) {
  const config = await readProviderConfig()
  const providers = config.providers.map((item) => ({ ...item, isDefault: item.id === id }))
  if (!providers.some((item) => item.isDefault)) throw new HttpError('找不到这个模型配置', 404)
  await writeJsonFile(configPath, { providers })
  return (await resolvedProviders()).map(publicProvider)
}

async function activeProvider(id) {
  const providers = await resolvedProviders()
  const provider = id ? providers.find((item) => item.id === id) : providers.find((item) => item.isDefault) || providers[0]
  if (!provider || !provider.baseUrl || !provider.apiKey || !provider.model) throw new HttpError('请先在设置的 API 管理中完成模型配置', 503)
  return provider
}

export const modelTaskTypes = ['quickExplain', 'deepExplore', 'visionOcr', 'mistakeAnalysis', 'questionGeneration', 'noteIntegration']

export async function readModelAssignments() {
  const stored = await readJsonFile(assignmentPath, { assignments: [] })
  return Array.isArray(stored.assignments) ? stored.assignments.filter((item) => modelTaskTypes.includes(item.task)) : []
}

export async function saveModelAssignments(input) {
  const providers = await resolvedProviders()
  const providerIds = new Set(providers.map((provider) => provider.id))
  const assignments = Array.isArray(input.assignments) ? input.assignments : []
  const normalized = assignments.filter((item) => modelTaskTypes.includes(item.task) && providerIds.has(item.providerId)).map((item) => ({ task: item.task, providerId: item.providerId, updatedAt: new Date().toISOString() }))
  await writeJsonFile(assignmentPath, { assignments: normalized })
  return normalized
}

export async function activeProviderForTask(task, fallbackId) {
  if (fallbackId) return activeProvider(fallbackId)
  const assignments = await readModelAssignments()
  const assignment = assignments.find((item) => item.task === task)
  return activeProvider(assignment?.providerId)
}

export async function testModelAssignment(input) {
  const task = modelTaskTypes.includes(input.task) ? input.task : 'quickExplain'
  const provider = await activeProviderForTask(task, input.providerId)
  await callModel(provider, [{ role: 'user', content: 'Reply OK. Task: ' + task }], { max_tokens: 10, timeoutMs: 10_000 })
  return { ok: true, task, providerId: provider.id, message: '任务模型可用：' + provider.name }
}

function completionUrl(baseUrl) {
  const trimmed = baseUrl.replace(/\/+$/, '')
  return trimmed.endsWith('/chat/completions') ? trimmed : trimmed + '/chat/completions'
}

export async function callModel(provider, messages, options = {}) {
  const { timeoutMs = 60_000, ...modelOptions } = options
  const payload = { model: provider.model, temperature: 0.1, messages, ...modelOptions }
  let response
  try {
    response = await fetch(completionUrl(provider.baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + provider.apiKey },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new HttpError('API 连接超时', 504)
    throw new HttpError('无法连接 API：' + (error instanceof Error ? error.message : '网络错误'), 502)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new HttpError(data.error?.message || '模型请求失败：' + response.status, response.status >= 500 ? 502 : 400)
  return data
}

const maxImageBytes = 10 * 1024 * 1024

async function readMultipartImage(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) { size += chunk.length; if (size > maxImageBytes) throw new HttpError('图片不能超过 10MB', 413); chunks.push(chunk) }
  const buffer = Buffer.concat(chunks)
  const contentType = request.headers['content-type'] || ''
  const match = contentType.match(/boundary=([^;]+)/)
  if (!match) throw new HttpError('请求缺少 multipart boundary')
  const boundary = Buffer.from('--' + match[1])
  const start = buffer.indexOf(Buffer.from('\r\n\r\n'))
  const end = buffer.indexOf(Buffer.concat([Buffer.from('\r\n'), boundary]), start + 4)
  if (start < 0 || end < 0) throw new HttpError('未找到上传图片')
  const mimeType = buffer.subarray(0, start).toString('utf8').match(/Content-Type:\s*(image\/[a-z0-9.+-]+)/i)?.[1]
  if (!mimeType || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType.toLowerCase())) throw new HttpError('只支持 JPEG、PNG 和 WebP 图片')
  return { data: buffer.subarray(start + 4, end), mimeType }
}

export async function testProvider(id) {
  const provider = await activeProvider(id)
  await callModel(provider, [{ role: 'user', content: '请只回答 OK。' }], { max_tokens: 10, timeoutMs: 10_000 })
  return { ok: true, message: '连接成功：' + provider.name }
}

export async function testVisionProvider(id) {
  const provider = await activeProvider(id)
  const transparentPixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  await callModel(provider, [{ role: 'user', content: [{ type: 'text', text: '请只回答 OK。' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,' + transparentPixel } }] }], { max_tokens: 10, timeoutMs: 45_000 })
  return { ok: true, message: '视觉能力测试成功：' + provider.name }
}

function validateMistakeResult(value) {
  if (!value || typeof value !== 'object') throw new Error('模型返回格式无效')
  if (typeof value.recognizedText !== 'string' || typeof value.errorType !== 'string' || typeof value.explanation !== 'string' || typeof value.reviewAdvice !== 'string' || !Array.isArray(value.knowledgePointSuggestions)) throw new Error('模型返回缺少必要字段')
  return { ...value, subject: typeof value.subject === 'string' ? value.subject : '心理学', confidence: typeof value.confidence === 'number' ? Math.max(0, Math.min(1, value.confidence)) : 0.5 }
}

function validateNoteDraft(value) {
  if (!value || typeof value !== 'object') throw new Error('模型返回格式无效')
  return {
    recognizedText: typeof value.recognizedText === 'string' ? value.recognizedText : '',
    integratedNote: typeof value.integratedNote === 'string' ? value.integratedNote : '',
    outline: value.outline && typeof value.outline === 'object' ? { title: String(value.outline.title || '笔记大纲'), items: Array.isArray(value.outline.items) ? value.outline.items.map(String).slice(0, 12) : [] } : { title: '笔记大纲', items: [] },
    mindMap: value.mindMap && typeof value.mindMap === 'object' ? value.mindMap : { id: 'root', title: '心理学笔记', children: [] },
    knowledgePointSuggestions: Array.isArray(value.knowledgePointSuggestions) ? value.knowledgePointSuggestions.map(String).slice(0, 10) : [],
    reviewAdvice: typeof value.reviewAdvice === 'string' ? value.reviewAdvice : '',
    confidence: typeof value.confidence === 'number' ? Math.max(0, Math.min(1, value.confidence)) : 0.5,
  }
}

function validateExploreDraft(value) {
  if (!value || typeof value !== 'object') throw new Error('模型返回格式无效')
  return {
    title: typeof value.title === 'string' ? value.title.slice(0, 80) : '探索卡片',
    content: typeof value.content === 'string' ? value.content : '',
    keyPoints: Array.isArray(value.keyPoints) ? value.keyPoints.map(String).slice(0, 8) : [],
    outline: Array.isArray(value.outline) ? value.outline.map(String).slice(0, 10) : [],
    mnemonic: typeof value.mnemonic === 'string' ? value.mnemonic : '',
    reviewAdvice: typeof value.reviewAdvice === 'string' ? value.reviewAdvice : '',
    confidence: typeof value.confidence === 'number' ? Math.max(0, Math.min(1, value.confidence)) : 0.5,
  }
}

function validateGeneratedQuestions(value) {
  if (!value || typeof value !== 'object') throw new Error('模型返回格式无效')
  return {
    questions: Array.isArray(value.questions) ? value.questions.slice(0, 8).flatMap((item) => {
      if (!item || typeof item !== 'object' || !String(item.stem || '').trim() || !Array.isArray(item.options) || item.options.length < 2) return []
      return [{ stem: String(item.stem).trim(), options: item.options.map(String).slice(0, 4), answer: typeof item.answer === 'number' ? item.answer : 0, explanation: String(item.explanation || '').trim(), difficulty: ['基础', '进阶', '挑战'].includes(item.difficulty) ? item.difficulty : '基础', frequency: ['高频', '常考', '常规', '了解'].includes(item.frequency) ? item.frequency : '了解' }]
    }) : [],
    reviewAdvice: typeof value.reviewAdvice === 'string' ? value.reviewAdvice : '',
  }
}

export async function analyzeMistake(request) {
  const provider = await activeProviderForTask('mistakeAnalysis')
  const image = await readMultipartImage(request)
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研错题分析助手。只返回 JSON，字段必须是 recognizedText, subject, chapterSuggestion, knowledgePointSuggestions, userAnswer, correctAnswer, errorType, explanation, reviewAdvice, confidence。' }, { role: 'user', content: [{ type: 'text', text: '请识别这张错题图片，分析错因并给出可执行的复习建议。' }, { type: 'image_url', image_url: { url: 'data:' + image.mimeType + ';base64,' + image.data.toString('base64') } }] }], { response_format: { type: 'json_object' }, timeoutMs: 60_000 })
  return validateMistakeResult(extractJson(data.choices?.[0]?.message?.content))
}

export async function analyzeNoteImage(request) {
  const provider = await activeProviderForTask('visionOcr')
  const image = await readMultipartImage(request)
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研智能笔记助手。只返回 JSON，字段为 recognizedText, integratedNote, outline, mindMap, knowledgePointSuggestions, reviewAdvice, confidence。mindMap 使用 {id,title,children[]} 树结构。' }, { role: 'user', content: [{ type: 'text', text: '请识别这张课程截图或图片笔记，整理为适合 312/347 心理学考研复习的结构化笔记、大纲和思维导图。' }, { type: 'image_url', image_url: { url: 'data:' + image.mimeType + ';base64,' + image.data.toString('base64') } }] }], { response_format: { type: 'json_object' }, timeoutMs: 60_000 })
  return validateNoteDraft(extractJson(data.choices?.[0]?.message?.content))
}

export async function integrateNote(input) {
  const provider = await activeProviderForTask('noteIntegration', input.providerId)
  const text = typeof input.text === 'string' ? input.text : ''
  if (!text.trim()) throw new HttpError('请提供需要整合的笔记内容')
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研智能笔记助手。只返回 JSON，字段为 recognizedText, integratedNote, outline, mindMap, knowledgePointSuggestions, reviewAdvice, confidence。' }, { role: 'user', content: '请把以下笔记整合为复习版结构化笔记，并生成大纲和思维导图：\n\n' + text }], { response_format: { type: 'json_object' }, timeoutMs: 60_000 })
  return validateNoteDraft(extractJson(data.choices?.[0]?.message?.content))
}

export async function explore(input) {
  const provider = await activeProviderForTask('deepExplore', input.providerId)
  const prompt = String(input.prompt || input.content || '').trim()
  if (!prompt) throw new HttpError('请输入探索内容')
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研探索助手。只返回 JSON，字段为 title, content, keyPoints, outline, mnemonic, reviewAdvice, confidence。' }, { role: 'user', content: prompt }], { response_format: { type: 'json_object' }, max_tokens: 1600, timeoutMs: 30_000 })
  return validateExploreDraft(extractJson(data.choices?.[0]?.message?.content))
}

export async function generateExploreCard(input) {
  const provider = await activeProviderForTask('deepExplore', input.providerId)
  const ctx = String(input.context || '').trim().slice(0, 3000)
  const prompt = String(input.prompt || '').trim()
  if (!ctx) throw new HttpError('请提供当前卡片上下文')
  if (!prompt) throw new HttpError('请输入探索方向')
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研探索助手。只返回 JSON，字段为 title, content, keyPoints, outline, mnemonic, reviewAdvice, confidence。根据上下文和用户提示生成分支卡片。' }, { role: 'user', content: '当前上下文：' + ctx + '\n\n用户提示：' + prompt }], { response_format: { type: 'json_object' }, max_tokens: 1600, timeoutMs: 30_000 })
  return validateExploreDraft(extractJson(data.choices?.[0]?.message?.content))
}

export async function generateExploreQuestions(input) {
  const provider = await activeProviderForTask('questionGeneration', input.providerId)
  const ctx = String(input.context || '').trim().slice(0, 3000)
  if (!ctx) throw new HttpError('请提供当前卡片上下文')
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研出题助手。只返回 JSON，字段为 questions[{stem,options,answer,explanation,difficulty,frequency}], reviewAdvice。' }, { role: 'user', content: '根据以下上下文生成 2-4 道选择题：\n\n' + ctx }], { response_format: { type: 'json_object' }, max_tokens: 2000, timeoutMs: 30_000 })
  return validateGeneratedQuestions(extractJson(data.choices?.[0]?.message?.content))
}

export async function summarizeExplorePath(input) {
  const list = Array.isArray(input.cards) ? input.cards : []
  if (!list.length) throw new HttpError('没有可总结的探索路径')
  const provider = await activeProviderForTask('deepExplore', input.providerId)
  const text = list.map((card, i) => (i + 1) + '. ' + (card.title || '') + '：' + (card.content || '').slice(0, 300)).join('\n\n')
  const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研探索助手的路径总结模块。只返回 JSON：{summary: string, keyTakeaways: string[], recommendedReview: string, confidence: number}' }, { role: 'user', content: '总结以下探索路径的核心结论和复习建议：\n\n' + text }], { response_format: { type: 'json_object' }, max_tokens: 1200, timeoutMs: 30_000 })
  const raw = extractJson(data.choices?.[0]?.message?.content)
  return { summary: String(raw.summary || ''), keyTakeaways: Array.isArray(raw.keyTakeaways) ? raw.keyTakeaways.map(String) : [], recommendedReview: String(raw.recommendedReview || ''), confidence: typeof raw.confidence === 'number' ? Math.max(0, Math.min(1, raw.confidence)) : 0.5 }
}

function localTermExplanation(term) {
  return { term: term || '', explanation: '这是 "' + (term || '') + '" 的初步解释。建议结合具体章节和练习来确认。' }
}

export async function explainTermEndpoint(input) {
  const term = String(input.term || input.text || '').trim()
  if (!term) return { ...localTermExplanation(term), confidence: 0, localFallback: true }
  try {
    const provider = await activeProviderForTask('quickExplain', input.providerId)
    const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研术语解释助手。只返回 JSON：{term, explanation, chapterSuggestion, relatedTerms: string[], confidence}' }, { role: 'user', content: '请解释心理学概念：' + term }], { response_format: { type: 'json_object' }, timeoutMs: 10_000 })
    return { ...localTermExplanation(term), ...extractJson(data.choices?.[0]?.message?.content), localFallback: false }
  } catch { return { ...localTermExplanation(term), confidence: 0, localFallback: true } }
}

function localSelectionDraft(selection, action) {
  const text = typeof selection?.text === 'string' ? selection.text.slice(0, 200) : ''
  const actions = { explain: '解释', question: '出题', note: '笔记', recite: '背诵', confusing: '易混', explore: '探索' }
  return { title: (actions[action] || '处理') + '：' + text.slice(0, 30), content: '对"' + text + '"的' + (actions[action] || '处理') + '结果。建议结合当前科目和章节上下文来完善。' }
}

export async function selectionActionEndpoint(input) {
  const action = String(input.action || '').trim()
  const selection = input.selection || input.textSelection || {}
  const validActions = ['explain', 'question', 'note', 'recite', 'confusing', 'explore']
  if (!validActions.includes(action)) throw new HttpError('不支持的动作类型')
  const fallback = localSelectionDraft(selection, action)
  try {
    const provider = await activeProviderForTask('quickExplain', input.providerId)
    const text = String(selection.text || '').slice(0, 1000)
    const context = String(selection.context || '').slice(0, 2000)
    const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研学习助手。根据选中文本和动作类型生成内容。只返回 JSON：{title, content, keyPoints?: string[]}' }, { role: 'user', content: '动作：' + action + '\n选中文本：' + text + '\n上下文：' + context }], { response_format: { type: 'json_object' }, timeoutMs: 10_000 })
    return { ...fallback, ...extractJson(data.choices?.[0]?.message?.content), localFallback: false }
  } catch { return { ...fallback, localFallback: true } }
}

function localReciteGenerate(input) {
  const items = Array.isArray(input.items) ? input.items : []
  return { packs: [{ title: '背诵项', items: items.slice(0, 6).map((item) => ({ title: String(item.title || '知识点').slice(0, 40), content: String(item.content || '').slice(0, 200), key: String(item.key || '') })) }], localFallback: true }
}

export async function reciteGenerateEndpoint(input) {
  const text = String(input.text || input.content || '').trim()
  const items = Array.isArray(input.items) ? input.items : []
  if (!text && !items.length) return localReciteGenerate(input)
  try {
    const provider = await activeProviderForTask('quickExplain', input.providerId)
    const content = text || items.map((item) => String(item.title || '') + '：' + String(item.content || '')).join('\n')
    const data = await callModel(provider, [{ role: 'system', content: '你是心理学考研背诵生成助手。只返回 JSON：{packs: [{title: string, items: [{title, content, key}]}]}' }, { role: 'user', content: '根据以下内容生成背诵包：\n\n' + content.slice(0, 3000) }], { response_format: { type: 'json_object' }, timeoutMs: 20_000 })
    return { ...localReciteGenerate(input), ...extractJson(data.choices?.[0]?.message?.content), localFallback: false }
  } catch { return localReciteGenerate(input) }
}

export function noteToMarkdown(note) {
  const lines = ['# ' + (note.title || '复习笔记'), '', '- 考试体系：' + (note.examCode || '未设置')]
  if (Array.isArray(note.tags) && note.tags.length) lines.push('- 标签：' + note.tags.join('、'))
  if (note.outline?.items?.length) lines.push('', '## ' + (note.outline.title || '笔记大纲'), ...note.outline.items.map((item) => '- ' + item))
  lines.push('')
  for (const block of note.blocks || []) {
    if (block.type === 'heading') lines.push('#'.repeat(block.level || 2) + ' ' + (block.content || ''), '')
    if (block.type === 'paragraph') lines.push(block.content || '', '')
    if (block.type === 'list') lines.push(...String(block.content || '').split('\n').filter(Boolean).map((item) => '- ' + item.replace(/^[-*]\s*/, '')), '')
    if (block.type === 'quote') lines.push('> ' + (block.content || ''), '')
    if (block.type === 'image') lines.push('![' + (block.content || '图片笔记') + '](attachment:' + (block.assetId || '') + ')', '')
  }
  if (note.aiDraft?.reviewAdvice) lines.push('## 复习建议', '', note.aiDraft.reviewAdvice)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}