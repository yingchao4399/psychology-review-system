import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, ChevronRight, FileArchive, FileText, Target, XCircle } from '../lucide-react'
import { knowledgePoints, questions } from '../content'
import { buildAgentContext } from '../domain/agent'
import { activeSubjects, subjectProgress } from '../domain/subjects'
import { useLibrary } from '../hooks/useLibrary'
import type { StudyPageProps } from '../components/pageTypes'
import { AgentPanel } from '../components/AgentPanel'

export function Dashboard({ state, update, today }: StudyPageProps) {
  const library = useLibrary()
  const allQuestions = [...questions, ...library.questionSets.flatMap((set) => set.questions)]
  const subjects = activeSubjects(state)
  const context = useMemo(() => buildAgentContext(state, library, today), [state, library, today])
  const recommended = useMemo(() => subjects
    .map((subject) => ({ subject, stats: subjectProgress(state, subject, knowledgePoints, allQuestions, library.reciteItems) }))
    .sort((a, b) => a.stats.progress - b.stats.progress)[0], [subjects, state, allQuestions, library.reciteItems])
  const plan = state.plans[today]
  const completed = plan?.tasks.filter((task) => task.completed).length ?? 0
  const pendingDrafts = library.agentDrafts.filter((draft) => draft.status === 'draft').length
  const aiDrafts = library.notes.filter((note) => note.aiDraft).length + library.studyCards.filter((card) => card.aiDraft && !card.savedToNoteId).length

  return <div className="stack gap-lg agent-home agent-home-focused">
    <AgentPanel state={state} update={update} today={today} compact title="现在学习" />

    <details className="panel agent-observation-panel">
      <summary>
        <span><Target size={17} /><strong>Agent 观察面板</strong><small>查看推荐所依据的学习状态</small></span>
        <span className="agent-observation-summary">{context.evidence.length} 条依据 · {pendingDrafts} 条待确认 <ChevronRight size={16} /></span>
      </summary>
      <div className="agent-observation-body">
        <div className="source-stats agent-observation-stats">
          <Link to="/practice?mode=due"><XCircle size={15} /><span>到期错题</span><strong>{context.dueMistakeCount} 道</strong></Link>
          <Link to="/plan"><Target size={15} /><span>今日计划</span><strong>{completed}/{plan?.tasks.length ?? 0}</strong></Link>
          <Link to="/recite"><BookOpen size={15} /><span>背诵内容</span><strong>{context.reciteCount} 个</strong></Link>
          <Link to="/classify"><FileArchive size={15} /><span>待归类</span><strong>{context.pendingClassificationCount} 项</strong></Link>
          <Link to="/notes"><FileText size={15} /><span>AI 草稿</span><strong>{aiDrafts} 个</strong></Link>
          <Link to="/archive"><FileArchive size={15} /><span>归档资料</span><strong>{context.archiveCount} 份</strong></Link>
        </div>
        <div className="agent-observation-focus">
          <div><p className="eyebrow">当前建议科目</p><h3>{recommended?.subject.name ?? '先完成一次提问或练习'}</h3><p className="muted">{recommended ? `掌握度 ${recommended.stats.progress}% · ${recommended.stats.questionCount} 道题 · ${recommended.stats.mistakeCount} 道未掌握错题` : '积累学习证据后，Agent 会自动调整推荐。'}</p></div>
          <Link className="text-link" to="/knowledge">进入学习库 <ChevronRight size={14} /></Link>
        </div>
      </div>
    </details>
  </div>
}