import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BookOpen, Check, ChevronRight } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { addActivity, completeMatchingTask } from '../domain/actions'
import { chapterProgress } from '../domain/progress'
import { activeSubjects, subjectForChapter, subjectProgress } from '../domain/subjects'
import type { StudyPageProps } from '../components/pageTypes'

export function Knowledge({ state, update, today }: StudyPageProps) {
  const [params] = useSearchParams()
  const requestedPoint = params.get('point')
  const requestedChapter = knowledgePoints.find((point) => point.id === requestedPoint)?.chapterId
  const requestedSubject = requestedChapter ? subjectForChapter(requestedChapter) : undefined
  const subjects = activeSubjects(state)
  const [selectedSubjectId, setSelectedSubjectId] = useState(requestedSubject ?? subjects[0]?.id ?? 'general-psychology')
  const modules = chapters.filter((chapter) => (chapter.subjectId ?? subjectForChapter(chapter.id)) === selectedSubjectId)
  const [selectedModuleId, setSelectedModuleId] = useState(requestedChapter ?? modules[0]?.id ?? chapters[0]?.id ?? 'intro')
  const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? subjects[0]
  const module = modules.find((item) => item.id === selectedModuleId) ?? modules[0] ?? chapters[0]
  const points = knowledgePoints.filter((point) => point.chapterId === module?.id)
  const progress = module ? chapterProgress(state, module.id, knowledgePoints, questions) : 0
  const subjectStats = selectedSubject ? subjectProgress(state, selectedSubject, knowledgePoints, questions) : undefined
  const learnedInSubject = useMemo(() => knowledgePoints.filter((point) => (point.subjectId ?? subjectForChapter(point.chapterId)) === selectedSubjectId && state.knowledgeProgress[point.id]).length, [selectedSubjectId, state.knowledgeProgress])

  const selectSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId)
    const firstModule = chapters.find((chapter) => (chapter.subjectId ?? subjectForChapter(chapter.id)) === subjectId)
    if (firstModule) setSelectedModuleId(firstModule.id)
  }

  const mark = (pointId: string) => update((current) => {
    const alreadyDone = current.knowledgeProgress[pointId]
    let next = { ...current, knowledgeProgress: { ...current.knowledgeProgress, [pointId]: !alreadyDone } }
    if (!alreadyDone) {
      const point = knowledgePoints.find((item) => item.id === pointId)
      const subjectId = point?.subjectId ?? subjectForChapter(point?.chapterId)
      next = addActivity(next, { date: today, type: 'learn', minutes: 10, subjectId, chapterId: module?.id })
      next = completeMatchingTask(next, today, 'learn', pointId)
    }
    return next
  })

  return <div className="stack gap-lg">
    <section className="section-intro">
      <div><p className="eyebrow">科目化知识库</p><h2>按考试科目组织知识，再进入具体模块。</h2><p className="muted">312/347 科目方案会影响知识库、计划、题库、错题、笔记和背诵筛选。</p></div>
      <div className="intro-count"><strong>{learnedInSubject}</strong><span>/ {knowledgePoints.filter((point) => (point.subjectId ?? subjectForChapter(point.chapterId)) === selectedSubjectId).length} 已学</span></div>
    </section>

    <div className="knowledge-layout subject-knowledge-layout">
      <aside className="chapter-list panel subject-list">
        {subjects.map((subject) => {
          const stats = subjectProgress(state, subject, knowledgePoints, questions)
          return <button key={subject.id} className={`chapter-item ${subject.id === selectedSubjectId ? 'selected' : ''}`} onClick={() => selectSubject(subject.id)}>
            <span className="chapter-num" style={{ color: subject.color }}>{String(subject.order).padStart(2, '0')}</span>
            <span><strong>{subject.name}</strong><small>{stats.progress}% · {stats.questionCount} 题</small></span>
            <ChevronRight size={15} />
          </button>
        })}
      </aside>

      <aside className="chapter-list panel module-list">
        {modules.length ? modules.map((item) => <button key={item.id} className={`chapter-item ${item.id === selectedModuleId ? 'selected' : ''}`} onClick={() => setSelectedModuleId(item.id)}>
          <span className="chapter-num" style={{ color: item.color }}>{String(item.index).padStart(2, '0')}</span>
          <span><strong>{item.title}</strong><small>{chapterProgress(state, item.id, knowledgePoints, questions)}% 已掌握</small></span>
          <ChevronRight size={15} />
        </button>) : <div className="empty-state compact"><BookOpen size={20} /><span>这个科目还没有内置模块，可先导入题库或添加笔记。</span></div>}
      </aside>

      <section className="panel knowledge-detail">
        {module ? <>
          <div className="knowledge-detail-head">
            <div><span className="chapter-kicker" style={{ color: selectedSubject?.color ?? module.color }}>{selectedSubject?.name ?? '待归类'} · MODULE {String(module.index).padStart(2, '0')}</span><h3>{module.title}</h3><p className="muted">{module.description}</p></div>
            <div className="chapter-score"><strong>{progress}%</strong><span>模块进度</span></div>
          </div>
          {subjectStats && <div className="subject-summary-strip"><span>科目掌握 {subjectStats.progress}%</span><span>{subjectStats.questionCount} 题</span><span>{subjectStats.mistakeCount} 道未掌握错题</span><span>{subjectStats.reciteCount} 个背诵项</span></div>}
          <div className="progress-track large"><i style={{ width: `${progress}%`, background: module.color }} /></div>
          <div className="knowledge-toolbar"><span>{points.length} 个核心知识点 · 每项约 10 分钟</span></div>
          <div className="knowledge-cards">{points.map((point) => {
            const done = Boolean(state.knowledgeProgress[point.id])
            return <article className={`knowledge-card ${done ? 'knowledge-done' : ''}`} key={point.id}>
              <div className="knowledge-card-top"><span className={`tag ${point.importance === '重点' ? 'tag-coral' : 'tag-soft'}`}>{point.importance}</span><button className={`icon-btn ${done ? 'is-done' : ''}`} onClick={() => mark(point.id)} aria-label={done ? '标记为未学习' : '标记为已学习'}>{done ? <Check size={16} /> : <BookOpen size={16} />}</button></div>
              <h4>{point.title}</h4>
              <p>{point.summary}</p>
              <button className={`knowledge-action ${done ? 'done' : ''}`} onClick={() => mark(point.id)}>{done ? '已完成 · 点击撤销' : '标记为已学习'}</button>
            </article>
          })}</div>
        </> : <div className="empty-state"><BookOpen size={24} /><span>请选择一个科目模块。</span></div>}
      </section>
    </div>
  </div>
}
