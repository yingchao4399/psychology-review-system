import type { AgentActionDraft, AgentRun, AgentRunStatus } from '../types'

const allowedTransitions: Record<AgentRunStatus, AgentRunStatus[]> = {
  observing: ['retrieving', 'failed'],
  retrieving: ['deciding', 'failed'],
  deciding: ['drafting', 'failed'],
  drafting: ['waiting_confirmation', 'completed', 'failed'],
  waiting_confirmation: ['committing', 'completed', 'failed', 'reverted'],
  committing: ['waiting_confirmation', 'completed', 'failed', 'reverted'],
  completed: ['reverted'],
  failed: ['observing', 'waiting_confirmation'],
  reverted: [],
}

export function canTransitionAgentRun(from: AgentRunStatus, to: AgentRunStatus) {
  return from === to || allowedTransitions[from].includes(to)
}

export function transitionAgentRun(run: AgentRun, status: AgentRunStatus, message: string, at = new Date().toISOString()): AgentRun {
  const current = run.status as AgentRunStatus
  if (!canTransitionAgentRun(current, status)) throw new Error(`Agent Run 不能从 ${current} 跳转到 ${status}。`)
  return {
    ...run,
    status,
    phaseHistory: [...(run.phaseHistory ?? []), { status, at, message }],
    completedAt: ['completed', 'failed', 'reverted'].includes(status) ? at : undefined,
    failureReason: status === 'failed' ? message : status === 'completed' ? undefined : run.failureReason,
  }
}

export function reconcileAgentRunDrafts(run: AgentRun, drafts: AgentActionDraft[], message = 'Agent 草稿状态已更新。') {
  const related = drafts.filter((draft) => run.draftIds.includes(draft.id))
  const pending = related.filter((draft) => draft.status === 'draft')
  if (pending.length) {
    const next = run.status === 'waiting_confirmation'
      ? { ...run, completedAt: undefined }
      : transitionAgentRun(run, 'waiting_confirmation', message)
    return { ...next, failureReason: pending.some((draft) => draft.lastError) ? pending.find((draft) => draft.lastError)?.lastError : undefined }
  }
  if (run.status === 'completed') return run
  return transitionAgentRun(run, 'completed', related.every((draft) => draft.status === 'discarded') ? '用户已处理并丢弃全部草稿。' : message)
}
