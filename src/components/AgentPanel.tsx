import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Brain, Check, ChevronRight, Clock3, FileText } from '../lucide-react'
import { buildAgentContext, primaryAgentAction } from '../domain/agent'
import { nextBestActions } from '../domain/agentNextAction'
import { runAgentConversation } from '../domain/agentRuntime'
import { useLibrary } from '../hooks/useLibrary'
import { AgentRunStatusBar } from './AgentRunStatusBar'
import type { StorageState } from '../types'

export function AgentPanel({ state, today, compact = false, title = '学习 Agent' }: { state: StorageState; update: (next: StorageState | ((current: StorageState) => StorageState)) => void; today: string; compact?: boolean; title?: string }) {
  const library = useLibrary()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const session = library.agentSessions[0]
  const messages = session ? library.agentMessages.filter((message) => message.sessionId === session.id).slice(-6) : []
  const drafts = library.agentDrafts.filter((draft) => draft.status === 'draft')
  const context = useMemo(() => buildAgentContext(state, library, today), [state, library, today])
  const primary = primaryAgentAction(context)
  const latestRun = library.agentRuns[0]
  const recommendations = useMemo(() => nextBestActions(context), [context])

  const send = async (preset?: string) => {
    const content = (preset ?? input).trim()
    if (!content || busy) return
    setBusy(true)
    setStatus('正在读取学习证据…')
    try {
      const result = await runAgentConversation({ input: content, state, library, today, session, title: compact ? '今日学习 Agent' : '学习 Agent 对话', onStatus: (_phase, message) => setStatus(message) })
      setInput('')
      setStatus(result.reply.actionDrafts.length ? 'Agent 已生成行动草稿，请在右下角收件箱确认。' : 'Agent 已完成本次建议。')
      await library.refresh()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Agent 暂时无法完成这次建议。')
    } finally {
      setBusy(false)
    }
  }

  if (compact) return <section className="agent-now panel">
    <div className="agent-now-head">
      <div><p className="eyebrow">现在学习</p><h2>{primary.title}</h2><p>{primary.description}</p>{primary.reason && <small className="muted">推荐依据：{primary.reason}</small>}</div>
      <span className={`tag ${primary.priority === 'high' ? 'tag-coral' : 'tag-teal'}`}>{primary.priority === 'high' ? '优先处理' : 'Agent 建议'}</span>
    </div>
    <AgentRunStatusBar run={latestRun} compact />
    <div className="agent-now-actions">
      <Link className="btn btn-primary" to={primary.href ?? '/agent'}><Clock3 size={15} />{primary.cta ?? '开始这一步'}</Link>
      <button className="btn btn-secondary" disabled={busy} onClick={() => void send('我今天只有 30 分钟，请安排最高效率复习路线。')}><Brain size={15} />30 分钟路线</button>
      <Link className="text-link" to="/agent">问学习 Agent <ChevronRight size={14} /></Link>
      <span className="agent-draft-count">待确认 {drafts.length}</span>
    </div>
    <div className="agent-now-input">
      <input value={input} placeholder="直接问 Agent：我现在最该学什么？" onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void send() }} />
      <button className="btn btn-primary" disabled={busy || !input.trim()} onClick={() => void send()}><Brain size={15} />发送</button>
    </div>
    <div className="agent-next-actions">
      {recommendations.slice(1, 4).map((item) => <Link key={item.id} to={item.href ?? '/agent'}><span>{item.title}</span><small>{item.reason}</small><ChevronRight size={13} /></Link>)}
    </div>
    <div className="agent-evidence-strip">
      {context.evidence.slice(0, 3).map((item) => <Link key={item.id} to={item.href ?? '/agent'}><FileText size={13} /><span>{item.title}</span><small>{item.status === 'verified' ? '已关联' : '待核验'}</small></Link>)}
      {!context.evidence.length && <span>还没有足够学习证据。可以先提问、上传资料或完成一次练习。</span>}
    </div>
    {status && <div className="api-feedback success"><Check size={14} />{status}</div>}
  </section>

  return <section className="panel agent-panel">
    <div className="panel-heading"><div><p className="eyebrow">Agent 对话</p><h3>{title}</h3></div><span className="tag tag-teal">草稿需确认</span></div>
    <AgentRunStatusBar run={latestRun} />
    <div className="agent-context-strip"><span>未完成 {context.unfinishedTaskCount}</span><span>到期错题 {context.dueMistakeCount}</span><span>待归类 {context.pendingClassificationCount}</span><span>待确认 {drafts.length}</span></div>
    <div className="agent-messages">
      {messages.length ? messages.map((message) => <div key={message.id} className={`agent-message ${message.role}`}><strong>{message.role === 'user' ? '你' : 'Agent'}</strong><p>{message.content}</p></div>) : <div className="agent-message agent"><strong>Agent</strong><p>你可以直接问概念、错题、计划或资料整理问题。高影响写入会先生成草稿，确认后再进入学习库。</p></div>}
    </div>
    <div className="agent-quick-prompts"><button onClick={() => void send('我今天只有 30 分钟，请安排复习路线。')}>30 分钟路线</button><button onClick={() => void send('帮我复盘今天到期的错题。')}>错题复盘</button><button onClick={() => void send('把最近笔记转成背诵项。')}>整理背诵</button></div>
    <div className="agent-input"><input value={input} placeholder="输入你要问的心理学考研问题…" onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void send() }} /><button className="btn btn-primary" disabled={busy || !input.trim()} onClick={() => void send()}><Brain size={15} />发送</button></div>
    <div className="agent-recommendations">{recommendations.slice(0, 3).map((item) => item.href ? <Link key={item.id} to={item.href}>{item.title}<ChevronRight size={13} /></Link> : <span key={item.id}>{item.title}</span>)}</div>
    {status && <div className="api-feedback success"><Check size={14} />{status}</div>}
  </section>
}
