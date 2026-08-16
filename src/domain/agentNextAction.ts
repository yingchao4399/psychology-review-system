import type { AgentContextSnapshot, AgentDashboardInsight, AgentEvidence } from '../types'

function evidenceIds(evidence: AgentEvidence[], kind?: AgentEvidence['kind']) {
  return evidence.filter((item) => !kind || item.kind === kind).slice(0, 3).map((item) => item.id)
}

type ScoredAction = AgentDashboardInsight & { score: number }

function action(input: ScoredAction) {
  return input
}

export function nextBestActions(context: AgentContextSnapshot) {
  const actions = [
    action({
      id: 'due-mistakes',
      title: context.dueMistakeCount ? '先复盘到期错题' : context.recentWrongCount ? '复盘刚刚答错的题' : '先复盘到期错题',
      description: context.dueMistakeCount ? `有 ${context.dueMistakeCount} 道错题到期，先处理可以防止遗忘窗口扩大。` : '暂无到期错题。',
      workspace: 'mistake',
      priority: context.dueMistakeCount || context.recentWrongCount ? 'high' : 'low',
      href: '/practice?mode=due',
      reason: context.dueMistakeCount ? '错题到期是最强学习证据，优先级高于新知识。' : '刚刚答错的题仍在工作记忆中，此时复盘成本最低。',
      evidenceIds: evidenceIds(context.evidence, 'mistake'),
      actionPrompt: '帮我复盘今天到期的错题，并生成补救路线。',
      cta: '开始错题复盘',
      score: context.dueMistakeCount ? 100 + context.dueMistakeCount * 8 : context.recentWrongCount ? 112 + context.recentWrongCount * 4 : 0,
    }),
    action({
      id: 'finish-plan',
      title: '完成今日最短任务',
      description: context.unfinishedTaskCount ? `还有 ${context.unfinishedTaskCount} 项计划未完成，先完成最短闭环。` : '今日计划已清空。',
      workspace: 'plan',
      priority: context.unfinishedTaskCount ? 'high' : 'low',
      href: '/plan',
      reason: '未完成计划会影响连续复习节奏，需要优先收尾。',
      evidenceIds: evidenceIds(context.evidence, 'plan'),
      actionPrompt: '我今天只有 30 分钟，请给我最短学习路线。',
      cta: '进入今日计划',
      score: context.unfinishedTaskCount ? 80 + context.unfinishedTaskCount * 4 : 0,
    }),
    action({
      id: 'classify',
      title: '清理待归类内容',
      description: context.pendingClassificationCount ? `${context.pendingClassificationCount} 条内容还没有进入科目体系，先归类才能进入复习闭环。` : '暂无待归类内容。',
      workspace: 'classify',
      priority: context.pendingClassificationCount ? 'medium' : 'low',
      href: '/classify',
      reason: '待归类内容会阻塞题库、资料和笔记进入计划。',
      evidenceIds: evidenceIds(context.evidence),
      actionPrompt: '帮我把待归类内容按 312/347 科目整理。',
      cta: '去归类',
      score: context.pendingClassificationCount ? 65 + context.pendingClassificationCount * 3 : 0,
    }),
    action({
      id: 'recite',
      title: '做一次主动背诵',
      description: context.reciteCount ? `已有 ${context.reciteCount} 个背诵项，可以做 3-10 分钟复盘。` : '可以先把最近笔记或错题转成背诵项。',
      workspace: 'recite',
      priority: context.reciteCount ? 'medium' : 'low',
      href: '/recite',
      reason: '背诵能把理解转成可输出答案，适合碎片时间。',
      evidenceIds: evidenceIds(context.evidence, 'studyCard'),
      actionPrompt: '帮我安排一次 10 分钟背诵复盘。',
      cta: '开始背诵',
      score: context.reciteCount ? 45 + context.reciteCount : 0,
    }),
    action({
      id: 'ask-agent',
      title: '从一个问题开始学习',
      description: '如果还没有明确证据，就先把一个不懂的问题交给 Agent，生成学习卡片。',
      workspace: 'agent',
      priority: 'medium',
      href: '/agent',
      reason: '提问能快速暴露薄弱点，并沉淀为后续练习资产。',
      evidenceIds: [],
      actionPrompt: '我现在不知道从哪里开始，请帮我判断下一步。',
      cta: '询问 Agent',
      score: context.evidence.length ? 20 : 60,
    }),
  ]
  return actions.sort((a, b) => b.score - a.score)
}

export function primaryNextBestAction(context: AgentContextSnapshot): AgentDashboardInsight {
  const [first] = nextBestActions(context)
  return first
}

