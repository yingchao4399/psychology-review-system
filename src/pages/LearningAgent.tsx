import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Brain, Check, ChevronRight, Clock3, FileText } from '../lucide-react'
import { buildAgentContext, primaryAgentAction } from '../domain/agent'
import { runAgentConversation } from '../domain/agentRuntime'
import { ExploreEmbedPanel } from '../components/ExploreEmbedPanel'
import { AgentRunStatusBar } from '../components/AgentRunStatusBar'
import { useLibrary } from '../hooks/useLibrary'
import type { StorageState } from '../types'

export function LearningAgent({ state, today }: { state: StorageState; update: (next: StorageState | ((current: StorageState) => StorageState)) => void; today: string }) {
  const library = useLibrary()
  const location = useLocation()
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const mode = new URLSearchParams(location.search).get('mode') === 'explore' ? 'explore' : 'local'
  const session = library.agentSessions.find((item) => item.title === '学习 Agent 对话') ?? library.agentSessions[0]
  const messages = session ? library.agentMessages.filter((message) => message.sessionId === session.id) : []
  const drafts = library.agentDrafts.filter((draft) => draft.status === 'draft')
  const context = useMemo(() => buildAgentContext(state, library, today), [state, library, today])
  const primary = primaryAgentAction(context)
  const lastRun = session ? library.agentRuns.find((run) => run.sessionId === session.id) : library.agentRuns[0]

  const switchMode = (nextMode: 'local' | 'explore') => navigate(nextMode === 'explore' ? '/agent?mode=explore' : '/agent')
  const send = async (preset?: string) => {
    const content = (preset ?? input).trim()
    if (!content || busy) return
    setBusy(true)
    setStatus('')
    try {
      const result = await runAgentConversation({ input: content, state, library, today, session, title: '学习 Agent 对话', onStatus: (_phase, message) => setStatus(message) })
      setInput('')
      setStatus(result.run.localFallback ? `智谱未返回有效正文，本次使用了本地模式。${result.reply.fallbackReason ? ` ${result.reply.fallbackReason}` : ''}` : result.reply.actionDrafts.length ? '智谱回答完成，并已生成可确认的学习草稿。' : '智谱回答完成。')
      await library.refresh()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Agent 暂时无法完成本次建议。')
    } finally {
      setBusy(false)
    }
  }

  const quickPrompts = ['工作记忆和短时记忆有什么区别？', '我今天只有 30 分钟，帮我安排学习路线。', '帮我复盘错题，找出错误模式。', '把记忆章节整理成 347 背诵提纲。']
  const evidence = lastRun?.evidence.length ? lastRun.evidence : context.evidence

  if (mode === 'explore') return <ExploreEmbedPanel state={state} today={today} />

  return <div className="learning-agent-page">
    <section className="learning-agent-hero">
      <div><p className="eyebrow">Agent-first learning</p><h1>学习 Agent</h1><p>先说清你要学什么。Agent 会读取当前学习证据，提出一个可执行动作，并把任何写入保留为可确认草稿。</p></div>
      <Link className="learning-agent-hero-card" to={primary.href ?? '/'}><Brain size={20} /><span>{primary.title}</span><ChevronRight size={16} /></Link>
    </section>

    <div className="learning-agent-mode-tabs" role="tablist" aria-label="学习 Agent 模式">
      <button className="active" onClick={() => switchMode('local')} role="tab" aria-selected="true">学习 Agent</button>
      <button onClick={() => switchMode('explore')} role="tab" aria-selected="false">外部 Explore</button>
    </div>

    <div className="learning-agent-layout">
      <section className="learning-agent-chat panel">
        <div className="panel-heading"><div><p className="eyebrow">对话与行动</p><h3>问一个和备考有关的问题</h3></div><span className="tag tag-teal">先确认再写入</span></div>
        <AgentRunStatusBar run={lastRun} />
        <div className="learning-agent-messages">
          {messages.length ? messages.map((message) => <article key={message.id} className={`learning-agent-message ${message.role}`}><strong>{message.role === 'user' ? '你' : 'Agent'}</strong><p>{message.content}</p></article>) : <article className="learning-agent-message agent"><strong>Agent</strong><p>例如：“工作记忆和短时记忆有什么区别？”我会返回解释、相关学习证据和一张待确认的学习卡片草稿。</p></article>}
        </div>
        <div className="learning-agent-prompts">{quickPrompts.map((prompt) => <button key={prompt} disabled={busy} onClick={() => void send(prompt)}>{prompt}</button>)}</div>
        <div className="learning-agent-input"><input value={input} placeholder="例如：帮我把这道错题的知识漏洞讲清楚" onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) void send() }} /><button className="btn btn-primary" disabled={busy || !input.trim()} onClick={() => void send()}><Brain size={15} />发送</button></div>
        {status && <div className="learning-agent-status"><Check size={14} />{status}</div>}
      </section>

      <aside className="learning-agent-context panel">
        <div className="panel-heading"><div><p className="eyebrow">本次依据</p><h3>Agent 观察到的学习证据</h3></div></div>
        <div className="agent-evidence-list">
          {evidence.length ? evidence.slice(0, 5).map((item) => <Link key={item.id} to={item.href ?? '/agent'}><FileText size={15} /><span><strong>{item.title}</strong><small>{item.detail}</small></span><em>{item.status === 'verified' ? '已关联' : item.status === 'context' ? '上下文' : '待核验'}</em></Link>) : <p className="muted">还没有可以引用的学习资产。上传资料、完成练习或创建笔记后，Agent 会优先使用它们。</p>}
        </div>
        <div className="learning-agent-context-grid"><span><strong>{context.unfinishedTaskCount}</strong>未完成计划</span><span><strong>{context.dueMistakeCount}</strong>到期错题</span><span><strong>{context.pendingClassificationCount}</strong>待归类</span><span><strong>{drafts.length}</strong>待确认草稿</span></div>
        <div className="learning-agent-links"><Link to="/"><Clock3 size={15} />现在学习<ChevronRight size={13} /></Link><Link to="/explore"><FileText size={15} />探索卡片库<ChevronRight size={13} /></Link><Link to="/classify"><FileText size={15} />处理待归类<ChevronRight size={13} /></Link></div>
      </aside>
    </div>
  </div>
}