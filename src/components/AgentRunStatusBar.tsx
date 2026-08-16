import { Check, Clock3, XCircle } from '../lucide-react'
import type { AgentRun } from '../types'

const labels: Record<string, string> = {
  observing: '观察状态',
  retrieving: '检索证据',
  deciding: '判断意图',
  drafting: '生成草稿',
  waiting_confirmation: '等待确认',
  committing: '写入中',
  completed: '已完成',
  failed: '失败',
  reverted: '已撤销',
}

export function AgentRunStatusBar({ run, compact = false }: { run?: AgentRun; compact?: boolean }) {
  if (!run) return <div className={compact ? 'agent-run-status compact empty' : 'agent-run-status empty'}><Clock3 size={14} /><span>Agent 暂无运行任务</span></div>
  const failed = run.status === 'failed'
  const done = run.status === 'completed'
  const waiting = run.status === 'waiting_confirmation'
  const icon = failed ? <XCircle size={14} /> : done || waiting ? <Check size={14} /> : <Clock3 size={14} />
  const latest = run.phaseHistory?.[run.phaseHistory.length - 1]
  const className = (compact ? 'agent-run-status compact' : 'agent-run-status') + ' ' + (failed ? 'failed' : done ? 'done' : waiting ? 'waiting' : 'active')
  return <div className={className}>
    {icon}
    <span>{labels[run.status] ?? run.status}</span>
    <small>{latest?.message || run.contextSummary}</small>
    <em>{run.evidence.length} 条依据 · {run.draftIds.length} 个草稿</em>
  </div>
}
