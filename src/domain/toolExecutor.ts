import { agentActionDraftDb, agentRunDb, commitAgentToolMutation } from '../indexedDb'
import { validateAgentDraft } from './agentToolRegistry'
import { reconcileAgentRunDrafts, transitionAgentRun } from './agentRunState'
import { buildToolMutationPlan } from './toolMutation'
import type { AgentActionDraft, AgentRun, LearningAssetLink, LearningEvidence, StorageState, ToolExecution, ToolExecutionResult } from '../types'

type StateUpdater = (next: StorageState | ((current: StorageState) => StorageState)) => void

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function evidenceKind(kind: string): LearningEvidence['sourceAssetType'] {
  if (kind === 'mistake') return 'mistake'
  if (kind === 'note') return 'note'
  if (kind === 'studyCard') return 'studyCard'
  if (kind === 'archive') return 'archiveItem'
  return undefined
}

function buildEvidence(draft: AgentActionDraft) {
  return (draft.evidence ?? []).map((item): LearningEvidence => ({
    id: uid('learning-evidence'),
    kind: item.kind === 'mistake' || item.kind === 'practice' ? 'practice_result' : item.status === 'verified' ? 'builtin_content' : 'model_inference',
    title: item.title,
    summary: item.detail,
    sourceAssetType: evidenceKind(item.kind),
    sourceAssetId: item.sourceId,
    subjectId: item.subjectId,
    chapterId: item.chapterId,
    confidence: item.status === 'verified' ? 0.9 : item.status === 'context' ? 0.6 : 0.3,
    createdBy: 'agent',
    createdAt: new Date().toISOString(),
  }))
}

function evidenceLinks(evidence: LearningEvidence[], draft: AgentActionDraft, assetIds: string[]): LearningAssetLink[] {
  const targetType: LearningAssetLink['targetType'] | undefined = draft.tool === 'createStudyCard' ? 'studyCard'
    : draft.tool === 'createNote' || draft.tool === 'reviewMistake' || draft.tool === 'summarizeContext' ? 'note'
      : draft.tool === 'createReciteItem' ? 'reciteItem'
        : draft.tool === 'createQuestion' ? 'questionSet'
          : undefined
  const targetId = draft.tool === 'createQuestion' ? assetIds[1] : assetIds[0]
  if (!targetType || !targetId) return []
  return evidence.flatMap((item) => item.sourceAssetType && item.sourceAssetId
    ? [{ id: uid('asset-link'), sourceType: item.sourceAssetType, sourceId: item.sourceAssetId, targetType, targetId, relation: 'derived_from' as const, createdAt: new Date().toISOString() }]
    : [])
}

async function relatedRun(draft: AgentActionDraft) {
  const runs = await agentRunDb.list().catch(() => [])
  return runs.filter((item) => item.sessionId === draft.sessionId && item.draftIds.includes(draft.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

async function relatedDrafts(run?: AgentRun) {
  if (!run) return []
  const drafts = await agentActionDraftDb.list().catch(() => [])
  return drafts.filter((draft) => run.draftIds.includes(draft.id))
}

async function keepDraftForRetry(draft: AgentActionDraft, message: string, run?: AgentRun, recordExecution = false, startedAt = new Date().toISOString()) {
  const retryable: AgentActionDraft = { ...draft, status: 'draft', lastError: message, retryCount: (draft.retryCount ?? 0) + 1, updatedAt: new Date().toISOString() }
  const drafts = (await relatedDrafts(run)).map((item) => item.id === draft.id ? retryable : item)
  const nextRun = run ? reconcileAgentRunDrafts(run, drafts, `执行失败，草稿已保留：${message}`) : undefined
  if (!recordExecution) {
    await agentActionDraftDb.put(retryable)
    if (nextRun) await agentRunDb.put(nextRun)
    return
  }
  const execution: ToolExecution = {
    id: uid('tool-execution'), toolName: draft.tool, draftId: draft.id, sessionId: draft.sessionId, status: 'error', input: JSON.stringify({ tool: draft.tool, title: draft.title, payload: draft.payload }), resultSummary: message, assetIds: [], evidenceIds: [], errorMessage: message, startedAt, completedAt: new Date().toISOString(),
  }
  await commitAgentToolMutation({ puts: [], evidence: [], links: [], draft: retryable, execution, run: nextRun })
}

export async function executeTool(draft: AgentActionDraft, state: StorageState, update: StateUpdater, today: string): Promise<ToolExecutionResult> {
  const startedAt = new Date().toISOString()
  const validationError = validateAgentDraft(draft)
  const initialRun = await relatedRun(draft)
  if (validationError) {
    await keepDraftForRetry(draft, validationError, initialRun, false, startedAt)
    throw new ToolExecutionError(validationError)
  }

  let plan
  try {
    plan = await buildToolMutationPlan(draft, state, today)
  } catch (error) {
    const message = error instanceof Error ? error.message : '无法生成工具执行计划。'
    await keepDraftForRetry(draft, message, initialRun, true, startedAt).catch(() => undefined)
    throw new ToolExecutionError(message)
  }

  let committingRun = initialRun
  if (committingRun) {
    if (committingRun.status === 'failed') committingRun = transitionAgentRun(committingRun, 'waiting_confirmation', '正在重试保留的草稿。')
    committingRun = transitionAgentRun(committingRun, 'committing', `正在执行：${draft.title}`)
    await agentRunDb.put(committingRun)
  }

  const appliedDraft: AgentActionDraft = { ...draft, status: 'applied', lastError: undefined, updatedAt: new Date().toISOString() }
  const allDrafts = (await relatedDrafts(committingRun)).map((item) => item.id === draft.id ? appliedDraft : item)
  const completedRun = committingRun ? reconcileAgentRunDrafts(committingRun, allDrafts, plan.message) : undefined
  const evidence = buildEvidence(draft)
  const links = [...(plan.links ?? []), ...evidenceLinks(evidence, draft, plan.assetIds)]
  const execution: ToolExecution = {
    id: uid('tool-execution'), toolName: draft.tool, draftId: draft.id, sessionId: draft.sessionId, status: 'success', input: JSON.stringify({ tool: draft.tool, title: draft.title, payload: draft.payload }), resultSummary: plan.message, assetIds: plan.assetIds, evidenceIds: evidence.map((item) => item.id), startedAt, completedAt: new Date().toISOString(),
  }

  if (plan.nextState) update(plan.nextState)
  try {
    await commitAgentToolMutation({ puts: plan.puts, evidence, links, draft: appliedDraft, execution, run: completedRun })
    return { execution, message: plan.message, evidenceIds: evidence.map((item) => item.id), assetIds: plan.assetIds }
  } catch (error) {
    if (plan.nextState) update(state)
    const message = error instanceof Error ? error.message : 'Agent 工具执行失败。'
    await keepDraftForRetry(draft, message, committingRun, true, startedAt).catch(() => undefined)
    throw new ToolExecutionError(message, execution.id)
  }
}

export class ToolExecutionError extends Error {
  constructor(message: string, public readonly executionId = '') {
    super(message)
    this.name = 'ToolExecutionError'
  }
}

