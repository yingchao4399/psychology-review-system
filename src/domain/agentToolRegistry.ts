import type { AgentActionDraft, AgentToolDefinition } from '../types'

export const executableAgentTools: AgentToolDefinition[] = [
  { name: 'createStudyCard', label: '创建学习卡片', workspace: 'knowledge', permission: 'writeAfterConfirm', description: '把问题、解释或资料摘录沉淀为可复习卡片。', outputType: 'studyCard', supportsUndo: true, validate: '需要标题或内容。', fallback: '保留为待确认学习卡片草稿。' },
  { name: 'createNote', label: '创建笔记', workspace: 'note', permission: 'writeAfterConfirm', description: '把 Agent 整理结果写入本地笔记。', outputType: 'note', supportsUndo: true, validate: '需要标题或正文。', fallback: '保留为笔记草稿。' },
  { name: 'createQuestion', label: '创建题目', workspace: 'practice', permission: 'writeAfterConfirm', description: '把题目草稿写入练习集。', outputType: 'question', supportsUndo: true, validate: '需要题干；选项不完整时标记待补全。', fallback: '保留为待补全题目草稿。' },
  { name: 'createReciteItem', label: '创建背诵项', workspace: 'recite', permission: 'writeAfterConfirm', description: '把考点压缩为可背诵内容。', outputType: 'reciteItem', supportsUndo: true, validate: '需要标题或内容。', fallback: '保留为背诵草稿。' },
  { name: 'createPlanTask', label: '生成今日路线', workspace: 'plan', permission: 'writeAfterConfirm', description: '由 Agent 生成可执行学习路线。', outputType: 'planTask', supportsUndo: false, validate: '需要时间或步骤。', fallback: '生成 30 分钟本地路线。' },
  { name: 'classifyContent', label: '归类内容', workspace: 'classify', permission: 'draft', description: '给资料、笔记或题目匹配科目与章节。', outputType: 'classification', supportsUndo: false, validate: '需要来源内容和目标科目。', fallback: '进入待归类中心。' },
  { name: 'reviewMistake', label: '分析错题', workspace: 'mistake', permission: 'draft', description: '生成错因、知识点补救和复习建议。', outputType: 'mistakeReview', supportsUndo: false, validate: '需要错题或题干。', fallback: '生成本地错题复盘建议。' },
  { name: 'summarizeContext', label: '生成诊断摘要', workspace: 'stats', permission: 'draft', description: '总结当前薄弱点与下一步行动。', outputType: 'summary', supportsUndo: false, validate: '需要学习证据。', fallback: '生成本地统计摘要。' },
]

export function getAgentTool(name: AgentActionDraft['tool']) {
  return executableAgentTools.find((tool) => tool.name === name)
}

export function validateAgentDraft(draft: AgentActionDraft) {
  const title = String(draft.title || draft.payload.title || '').trim()
  const content = String(draft.description || draft.payload.content || draft.payload.rawText || draft.payload.question || '').trim()
  if (!title && !content) return '草稿缺少标题或内容。'
  if (draft.tool === 'createQuestion') {
    const stem = String(draft.payload.questionStem || draft.payload.rawText || draft.payload.content || draft.description || '').trim()
    if (!stem) return '题目草稿缺少题干。'
  }
  if (draft.tool === 'createPlanTask') {
    const minutes = Number(draft.payload.minutes || 0)
    const steps = Array.isArray(draft.payload.steps) ? draft.payload.steps.length : 0
    if (!minutes && !steps) return '计划草稿缺少时间或步骤。'
  }  if (draft.tool === 'classifyContent') {
    const targetType = String(draft.payload.targetType || '').trim()
    const targetId = String(draft.payload.targetId || '').trim()
    const subjectId = String(draft.payload.subjectId || '').trim()
    if (!targetType || !targetId || !subjectId) return '归类草稿需要明确内容、科目和写回目标。'
  }
  return ''
}

