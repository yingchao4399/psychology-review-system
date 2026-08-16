import { useEffect, useMemo, useState } from 'react'
import { Check, FileText, Settings, X } from '../lucide-react'
import { agentActionDraftDb, agentRunDb } from '../indexedDb'
import { discardAgentDraft } from '../domain/agentTools'
import { executeTool } from '../domain/toolExecutor'
import { useHapticFeedback } from '../hooks/useHapticFeedback'
import { useLibrary } from '../hooks/useLibrary'
import type { AgentActionDraft, AgentRun, StorageState } from '../types'

function draftTypeLabel(draft: AgentActionDraft) {
  if (draft.tool === 'createPlanTask') return '计划'
  if (draft.tool === 'createStudyCard') return '学习卡片'
  if (draft.tool === 'createNote') return '笔记'
  if (draft.tool === 'createQuestion') return '题目'
  if (draft.tool === 'createReciteItem') return '背诵'
  if (draft.tool === 'reviewMistake') return '错题复盘'
  if (draft.tool === 'classifyContent') return '归类'
  return 'Agent'
}

export function AgentTaskInbox({
  state,
  update,
  today,
}: {
  state: StorageState
  update: (next: StorageState | ((current: StorageState) => StorageState)) => void
  today: string
}) {
  const [drafts, setDrafts] = useState<AgentActionDraft[]>([])
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const [statusTone, setStatusTone] = useState<'success' | 'error'>('success')
  const haptic = useHapticFeedback()
  const library = useLibrary()

  const refresh = async () => {
    const [items, nextRuns] = await Promise.all([agentActionDraftDb.list(), agentRunDb.list()])
    setDrafts(items.filter((item) => item.status === 'draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    setRuns(nextRuns.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  }

  useEffect(() => {
    void refresh().catch(() => undefined)
    const listener = () => void refresh().catch(() => undefined)
    window.addEventListener('agent-drafts-updated', listener)
    return () => window.removeEventListener('agent-drafts-updated', listener)
  }, [])

  const counts = useMemo(() => drafts.reduce<Record<string, number>>((map, draft) => {
    const label = draftTypeLabel(draft)
    return { ...map, [label]: (map[label] ?? 0) + 1 }
  }, {}), [drafts])

  const startEdit = (draft: AgentActionDraft) => {
    haptic('selection')
    setEditingId(draft.id)
    setEditTitle(draft.title)
    setEditDescription(draft.description)
  }

  const saveEdit = async (draft: AgentActionDraft) => {
    const payload = { ...draft.payload }
    if ('title' in payload) payload.title = editTitle
    if ('content' in payload) payload.content = editDescription
    const next: AgentActionDraft = {
      ...draft,
      title: editTitle.trim() || draft.title,
      description: editDescription.trim() || draft.description,
      payload,
      updatedAt: new Date().toISOString(),
    }
    await agentActionDraftDb.put(next)
    setEditingId('')
    setStatusTone('success')
    setStatus('草稿已更新，等待应用。')
    haptic('success')
    await refresh()
  }

  const apply = async (draft: AgentActionDraft) => {
    setBusy(draft.id)
    setStatus('')
    try {
      const result = await executeTool(draft, state, update, today)
      setStatusTone('success')
      setStatus(result.message)
      haptic('success')
      await refresh()
    } catch (error) {
      setStatusTone('error')
      setStatus(error instanceof Error ? error.message : '应用失败')
      haptic('error')
    } finally {
      setBusy('')
    }
  }

  const discard = async (draft: AgentActionDraft) => {
    setBusy(draft.id)
    setStatus('')
    try {
      const message = await discardAgentDraft(draft)
      setStatusTone('success')
      setStatus(message)
      haptic('warning')
      await refresh()
    } catch (error) {
      setStatusTone('error')
      setStatus(error instanceof Error ? error.message : '丢弃失败')
      haptic('error')
    } finally {
      setBusy('')
    }
  }

  return <section className={`agent-inbox ${open ? 'open' : ''} ${drafts.length ? 'has-drafts' : ''}`}>
    <button className="agent-inbox-toggle" onClick={() => { haptic('selection'); setOpen(!open) }} aria-expanded={open}>
      <span><FileText size={15} />Agent 待确认</span>
      <em>{drafts.length}</em>
    </button>
    {open && <div className="agent-inbox-body" role="dialog" aria-label="Agent 待确认草稿">
      <div className="agent-inbox-grabber" aria-hidden="true" />
      {drafts.length ? <>
        <div className="agent-inbox-summary">
          {Object.entries(counts).map(([label, count]) => <span key={label}>{label} {count}</span>)}
        </div>
        <div className="agent-inbox-list">
          {drafts.slice(0, 6).map((draft) => <article className="agent-inbox-card" key={draft.id}>
            <div className="agent-inbox-card-head"><span>{draftTypeLabel(draft)}</span><strong>{draft.title}</strong></div>
            {(() => {
              const run = runs.find((item) => item.draftIds.includes(draft.id))
              return run ? <small className="agent-inbox-run">Learning Run · {run.status}</small> : null
            })()}
            {draft.lastError && <div className="agent-inbox-error">上次失败：{draft.lastError}</div>}
            {editingId === draft.id ? <div className="agent-inbox-edit">
              <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
              <textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={3} />
              <div>
                <button className="btn btn-primary" onClick={() => void saveEdit(draft)}>保存编辑</button>
                <button className="btn btn-secondary" onClick={() => setEditingId('')}>取消</button>
              </div>
            </div> : <p>{draft.description}</p>}
            {draft.evidence?.length ? <div className="agent-inbox-evidence">
              依据：{draft.evidence.slice(0, 2).map((item) => <span key={item.id}>{item.title}</span>)}
            </div> : null}
            <div className="agent-inbox-actions">
              <button className="btn btn-primary" disabled={Boolean(busy)} onClick={() => void apply(draft)}><Check size={14} />{busy === draft.id ? '处理中' : draft.lastError ? `重试${draft.retryCount ? ` · ${draft.retryCount}` : ''}` : '应用'}</button>
              <button className="btn btn-secondary" disabled={Boolean(busy)} onClick={() => startEdit(draft)}><Settings size={14} />编辑</button>
              <button className="icon-btn" disabled={Boolean(busy)} onClick={() => void discard(draft)} aria-label="丢弃草稿"><X size={14} /></button>
            </div>
          </article>)}
        </div>
      </> : <div className="empty-state compact"><Check size={18} /><span>暂无待确认草稿。</span></div>}
      {status && <div className={`api-feedback ${statusTone}`}><Check size={14} />{status}</div>}
    </div>}
  </section>
}
