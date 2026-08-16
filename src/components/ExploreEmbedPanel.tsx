import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react'
import { Brain, Check, ExternalLink, FileText, RotateCcw, X } from '../lucide-react'
import { runAgentConversation } from '../domain/agentRuntime'
import { analyzeCapture, commitAutoCapture, EXPLORE_CAPTURE_SOURCE_URL, savePendingCapture, undoAutoCapture } from '../domain/capture'
import { useHapticFeedback } from '../hooks/useHapticFeedback'
import { useLibrary } from '../hooks/useLibrary'
import type { AgentCaptureJob, AgentSession, StorageState } from '../types'

const CONSENT_KEY = 'psychology-explore-capture-consent'

type IslandMode = 'chat' | 'capture'
type IslandStatus = 'idle' | 'analyzing' | 'classifying' | 'archiving' | 'archived' | 'needs-review' | 'failed' | 'reverted'

function statusLabel(status: IslandStatus) {
  return ({
    idle: 'Explore 已就绪',
    analyzing: '正在分析内容',
    classifying: '正在匹配学习库',
    archiving: '正在归档',
    archived: '已归档',
    'needs-review': '已存入待处理',
    failed: '归档失败',
    reverted: '已撤销归档',
  } as const)[status]
}

function statusTone(status: IslandStatus) {
  if (status === 'archived' || status === 'reverted') return 'success'
  if (status === 'failed') return 'error'
  if (status === 'needs-review') return 'warning'
  if (status === 'analyzing' || status === 'classifying' || status === 'archiving') return 'busy'
  return 'idle'
}

export function ExploreEmbedPanel({ state, today }: { state: StorageState; today: string }) {
  const library = useLibrary()
  const [frameKey, setFrameKey] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [slow, setSlow] = useState(false)
  const session = useMemo<AgentSession | undefined>(() => library.agentSessions.find((item) => item.title === 'Explore 灵动岛对话') ?? library.agentSessions[0], [library.agentSessions])

  useEffect(() => {
    setLoaded(false)
    setSlow(false)
    const timer = window.setTimeout(() => setSlow(true), 9000)
    return () => window.clearTimeout(timer)
  }, [frameKey])

  return <div className="explore-focus-workspace">
    <iframe key={frameKey} className="explore-focus-frame" title="Explore Chat" src={EXPLORE_CAPTURE_SOURCE_URL} onLoad={() => setLoaded(true)} referrerPolicy="no-referrer-when-downgrade" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals" />
    <ExploreDynamicIsland state={state} today={today} session={session} frameLoaded={loaded} slow={slow} onRefresh={() => setFrameKey((current) => current + 1)} />
  </div>
}

function ExploreDynamicIsland({ state, today, session, frameLoaded, slow, onRefresh }: { state: StorageState; today: string; session?: AgentSession; frameLoaded: boolean; slow: boolean; onRefresh: () => void }) {
  const library = useLibrary()
  const haptic = useHapticFeedback()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<IslandMode>('chat')
  const [chatText, setChatText] = useState('')
  const [captureText, setCaptureText] = useState('')
  const [status, setStatus] = useState<IslandStatus>('idle')
  const [detail, setDetail] = useState('')
  const [lastReply, setLastReply] = useState('')
  const [undoJob, setUndoJob] = useState<AgentCaptureJob | null>(null)
  const [busy, setBusy] = useState(false)
  const [consented, setConsented] = useState(() => localStorage.getItem(CONSENT_KEY) === '1')
  const pendingText = useRef('')
  const timer = useRef<number | null>(null)
  const closeTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current)
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
  }, [])

  const settleSuccess = (job: AgentCaptureJob) => {
    setUndoJob(job)
    setCaptureText('')
    pendingText.current = ''
    setStatus(job.status === 'needs-review' ? 'needs-review' : 'archived')
    setDetail(job.status === 'needs-review' ? '未可靠识别，已存入待处理笔记和 Agent 收件箱。' : `已自动归档为原文笔记${job.createdQuestionIds.length ? `和 ${job.createdQuestionIds.length} 道题目` : ''}。`)
    haptic(job.status === 'needs-review' ? 'warning' : 'success')
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 2600)
    window.setTimeout(() => setUndoJob((current) => current?.id === job.id ? null : current), 30_000)
  }

  const processCapture = async (text = pendingText.current) => {
    const value = text.trim()
    if (!value || busy) return
    setBusy(true)
    setStatus('analyzing')
    setDetail('正在识别笔记、题目和可关联的心理学知识点。')
    try {
      const analysis = await analyzeCapture(value, state)
      setStatus('classifying')
      setDetail('正在匹配科目、模块与知识点。')
      setStatus('archiving')
      const job = await commitAutoCapture({ rawText: value, analysis, state, sessionId: session?.id ?? 'explore-island' })
      await library.refresh()
      settleSuccess(job)
    } catch (error) {
      try {
        const job = await savePendingCapture(value, state, session?.id ?? 'explore-island', error instanceof Error ? error.message : '分析失败')
        await library.refresh()
        settleSuccess(job)
      } catch (fallbackError) {
        setStatus('failed')
        setDetail(fallbackError instanceof Error ? fallbackError.message : '归档失败，原文仍保留在灵动岛。')
        haptic('error')
      }
    } finally {
      setBusy(false)
    }
  }

  const queueCapture = (text: string) => {
    const value = text.trim()
    if (!value || busy) return
    pendingText.current = value
    setCaptureText(value)
    setMode('capture')
    setOpen(true)
    haptic('selection')
    if (!consented) {
      setStatus('idle')
      setDetail('首次使用需要确认：粘贴内容会发送到当前已配置模型分析，并只在成功持久化后清空输入。')
      return
    }
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void processCapture(value), 500)
  }

  const confirmConsent = () => {
    localStorage.setItem(CONSENT_KEY, '1')
    setConsented(true)
    haptic('success')
    void processCapture(captureText)
  }

  const undo = async () => {
    if (!undoJob) return
    setBusy(true)
    try {
      await undoAutoCapture(undoJob)
      await library.refresh()
      setCaptureText(undoJob.rawText)
      pendingText.current = undoJob.rawText
      setUndoJob(null)
      setOpen(true)
      setMode('capture')
      setStatus('reverted')
      setDetail('已撤销本次归档，原文已恢复到灵动岛。')
      haptic('warning')
    } catch (error) {
      setStatus('failed')
      setDetail(error instanceof Error ? error.message : '撤销失败。')
      haptic('error')
    } finally {
      setBusy(false)
    }
  }

  const sendChat = async () => {
    const input = chatText.trim()
    if (!input || busy) return
    setBusy(true)
    setStatus('analyzing')
    setDetail('Agent 正在结合当前学习上下文回答。')
    haptic('selection')
    try {
      const result = await runAgentConversation({ input, state, library, today, session, title: 'Explore 灵动岛对话' })
      setLastReply(result.reply.message)
      setChatText('')
      setStatus('idle')
      setDetail(result.reply.actionDrafts.length ? '已生成 Agent 草稿，可在收件箱中处理。' : 'Agent 已完成回答。')
      haptic('success')
      await library.refresh()
    } catch (error) {
      setStatus('failed')
      setDetail(error instanceof Error ? error.message : 'Agent 暂时无法回答。')
      haptic('error')
    } finally {
      setBusy(false)
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData('text/plain')
    if (!text.trim()) return
    event.preventDefault()
    queueCapture(text)
  }

  return <section className={`explore-dynamic-island ${open ? 'open' : ''} ${statusTone(status)}`} aria-live="polite">
    <button className="explore-island-pill" onClick={() => { haptic('selection'); setOpen((current) => !current) }} aria-expanded={open}>
      <span className={`explore-island-pulse ${busy ? 'busy' : ''}`} />
      <strong>{statusLabel(status)}</strong>
      <small>{frameLoaded ? 'AI 归档' : slow ? 'Explore 加载较慢' : '正在连接 Explore'}</small>
    </button>
    {open && <div className="explore-island-panel">
      <div className="explore-island-head">
        <div className="explore-island-tabs">
          <button className={mode === 'chat' ? 'active' : ''} onClick={() => setMode('chat')}>问 Agent</button>
          <button className={mode === 'capture' ? 'active' : ''} onClick={() => setMode('capture')}>粘贴归档</button>
        </div>
        <button className="icon-btn" aria-label="收起灵动岛" onClick={() => setOpen(false)}><X size={16} /></button>
      </div>
      {mode === 'chat' ? <div className="explore-island-content">
        <label><span>向学习 Agent 提问</span><textarea value={chatText} rows={3} placeholder="例如：这段 Explore 回答如何用于 347 复习？" onChange={(event) => setChatText(event.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy || !chatText.trim()} onClick={() => void sendChat()}><Brain size={15} />发送</button>
        {lastReply && <div className="explore-island-reply">{lastReply}</div>}
      </div> : <div className="explore-island-content">
        <label><span>粘贴 Explore 内容后自动分析归档</span><textarea value={captureText} rows={6} placeholder="粘贴笔记、题目、解析或提纲..." onPaste={onPaste} onChange={(event) => setCaptureText(event.target.value)} /></label>
        {!consented && captureText ? <button className="btn btn-primary" disabled={busy} onClick={confirmConsent}><Check size={15} />确认自动分析</button> : <button className="btn btn-secondary" disabled={busy || !captureText.trim()} onClick={() => void processCapture(captureText)}><FileText size={15} />立即分析</button>}
      </div>}
      <div className={`explore-island-status ${statusTone(status)}`}><span>{detail || '粘贴后将自动分类、保留原文并归档到学习库。'}</span>{undoJob && <button className="btn btn-secondary" disabled={busy} onClick={() => void undo()}><RotateCcw size={14} />撤销</button>}</div>
      <div className="explore-island-tools"><button onClick={onRefresh} title="刷新 Explore"><RotateCcw size={14} />刷新</button><a href={EXPLORE_CAPTURE_SOURCE_URL} target="_blank" rel="noreferrer"><ExternalLink size={14} />新窗口</a></div>
    </div>}
  </section>
}