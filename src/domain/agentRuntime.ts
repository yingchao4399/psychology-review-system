import { buildAgentContext, createQuestionStudyCardDraft, detectAgentIntent, fallbackAgentReply, type AgentLibrary } from './agent'
import { requestJson, type AiRequestPhase } from './aiRequest'
import { transitionAgentRun } from './agentRunState'
import { agentActionDraftDb, agentMessageDb, agentRunDb, agentSessionDb } from '../indexedDb'
import type { AgentActionDraft, AgentMessage, AgentReply, AgentRun, AgentRunStatus, AgentSession, StorageState } from '../types'

function uid(prefix: string) {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
}

async function requestAgent(input: string, context: unknown, sessionId: string, onStatus?: (phase: AiRequestPhase, message: string) => void): Promise<AgentReply | null> {
  try {
    return await requestJson<AgentReply>('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, context, sessionId }),
    }, {
      timeoutMs: 30_000,
      connectingAfterMs: 800,
      onPhase: onStatus,
    })
  } catch {
    onStatus?.('fallback', '模型响应较慢，已切换本地模式')
    return null
  }
}

export interface AgentConversationInput {
  input: string
  state: StorageState
  library: AgentLibrary
  today: string
  session?: AgentSession | null
  title?: string
  onStatus?: (phase: AiRequestPhase, message: string) => void
}

export interface AgentConversationResult {
  session: AgentSession
  reply: AgentReply
  run: AgentRun
}

export async function runAgentConversation(input: AgentConversationInput): Promise<AgentConversationResult> {
  const prompt = input.input.trim()
  if (!prompt) throw new Error('请输入要询问 Agent 的内容。')

  const now = new Date().toISOString()
  const session = input.session ?? {
    id: uid('agent-session'),
    title: input.title ?? '学习 Agent 对话',
    role: 'StudyOrchestratorAgent' as const,
    createdAt: now,
    updatedAt: now,
  }
  let run: AgentRun = {
    id: uid('agent-run'),
    sessionId: session.id,
    input: prompt,
    intent: detectAgentIntent(prompt),
    contextSummary: 'Agent 正在观察学习状态。',
    evidence: [],
    draftIds: [],
    status: 'observing',
    phaseHistory: [{ status: 'observing', at: now, message: '正在观察学习状态。' }],
    recommendationIds: [],
    toolNames: [],
    createdAt: now,
  }

  const advance = async (status: AgentRunStatus, message: string, patch: Partial<AgentRun> = {}) => {
    const at = new Date().toISOString()
    run = { ...transitionAgentRun(run, status, message, at), ...patch }
    await agentRunDb.put(run)
    window.dispatchEvent(new CustomEvent('agent-runs-updated'))
    input.onStatus?.(status === 'failed' ? 'failed' : status === 'completed' ? 'done' : 'preparing', message)
  }

  await agentRunDb.put(run)
  const context = buildAgentContext(input.state, input.library, input.today)
  const userMessage: AgentMessage = { id: uid('agent-message'), sessionId: session.id, role: 'user', content: prompt, createdAt: now }

  try {
    await advance('retrieving', '正在读取计划、错题、笔记和题库证据…', {
      evidence: context.evidence,
      contextSummary: `未完成任务 ${context.unfinishedTaskCount} 项；到期错题 ${context.dueMistakeCount} 道；待归类 ${context.pendingClassificationCount} 项。`,
    })
    const remote = await requestAgent(prompt, context, session.id, input.onStatus)
    const fallback = fallbackAgentReply(prompt, context, session.id)
    const usedLocalFallback = !remote || remote.localFallback === true
    await advance('deciding', usedLocalFallback ? `模型未返回有效正文，正在使用本地规则。${remote?.fallbackReason ? ` 原因：${remote.fallbackReason}` : ''}` : '模型已返回，正在合并本地学习证据。', { localFallback: usedLocalFallback })

    const reply = remote && !usedLocalFallback ? {
      ...remote,
      actionDrafts: remote.actionDrafts.map((draft) => ({ ...draft, evidence: draft.evidence ?? context.evidence.slice(0, 3) })),
    } : { ...fallback, localFallback: true, fallbackReason: remote?.fallbackReason }
    const intent = reply.intent === 'unknown' ? detectAgentIntent(prompt, context) : reply.intent
    const actionDrafts: AgentActionDraft[] = [...reply.actionDrafts]
    if ((intent === 'explore' || intent === 'unknown') && !actionDrafts.some((draft) => draft.tool === 'createStudyCard')) {
      actionDrafts.push(createQuestionStudyCardDraft({ sessionId: session.id, question: prompt, answer: reply.message, context, sourceMessageId: userMessage.id }))
    }

    await advance('drafting', '正在生成可确认行动草稿。', {
      intent,
      draftIds: actionDrafts.map((draft) => draft.id),
      recommendationIds: reply.recommendations.map((item) => item.id),
      toolNames: Array.from(new Set(actionDrafts.map((draft) => draft.tool))),
    })

    const agentMessage: AgentMessage = { id: uid('agent-message'), sessionId: session.id, role: 'agent', content: reply.message, intent, createdAt: new Date().toISOString() }
    const updatedSession = { ...session, updatedAt: new Date().toISOString() }
    await Promise.all([
      agentSessionDb.put(updatedSession),
      agentMessageDb.put(userMessage),
      agentMessageDb.put(agentMessage),
      ...actionDrafts.map((draft) => agentActionDraftDb.put(draft)),
    ])
    await advance(actionDrafts.length ? 'waiting_confirmation' : 'completed', actionDrafts.length ? '已生成草稿，等待用户确认。' : 'Agent 已完成本次回答。', {
      completedAt: actionDrafts.length ? undefined : new Date().toISOString(),
    })
    window.dispatchEvent(new CustomEvent('agent-drafts-updated'))
    return { session: updatedSession, reply: { ...reply, intent, actionDrafts }, run }
  } catch (error) {
    await advance('failed', error instanceof Error ? error.message : '未知错误', {
      intent: detectAgentIntent(prompt),
      completedAt: new Date().toISOString(),
      failureReason: error instanceof Error ? error.message : '未知错误',
    }).catch(() => undefined)
    throw error
  }
}

