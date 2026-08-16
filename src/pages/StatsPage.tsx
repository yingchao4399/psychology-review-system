import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, Check, CircleHelp, Clock3, Target } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { chapterProgress, totalStudyMinutes, weeklySummaries } from '../domain/progress'
import { answerAccuracy } from '../domain/stats'
import { collectPendingClassifications } from '../domain/classification'
import { activeSubjects, subjectForChapter, subjectProgress, subjectTemplates } from '../domain/subjects'
import type { StudyPageProps } from '../components/pageTypes'
import { Metric } from '../components/Metric'
import { useLibrary } from '../hooks/useLibrary'
import { reciteItemDb } from '../indexedDb'
import { reciteStats } from '../domain/recite'
import type { ReciteItem } from '../types'

export function StatsPage({ state, today }: StudyPageProps) {
  const library = useLibrary()
  const [reciteItems, setReciteItems] = useState<ReciteItem[]>([])

  useEffect(() => {
    void reciteItemDb.list().then(setReciteItems).catch(() => setReciteItems([]))
  }, [])

  const allQuestions = [...questions, ...library.questionSets.flatMap((set) => set.questions)]
  const questionById = new Map(allQuestions.map((question) => [question.id, question]))
  const subjects = activeSubjects(state)
  const minutes = totalStudyMinutes(state.activities)
  const weekly = weeklySummaries(state, today)
  const maxMinutes = Math.max(1, ...weekly.map((day) => day.minutes))
  const chapterRows = chapters.map((chapter) => ({ chapter, value: chapterProgress(state, chapter.id, knowledgePoints, allQuestions) }))
  const weak = [...chapterRows].sort((a, b) => a.value - b.value).slice(0, 3)
  const wrongCounts = state.answers.filter((answer) => !answer.correct).reduce<Record<string, number>>((result, answer) => {
    const question = questionById.get(answer.questionId)
    if (question) result[question.knowledgePointId] = (result[question.knowledgePointId] ?? 0) + 1
    return result
  }, {})
  const errorPoints = Object.entries(wrongCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, count]) => ({ point: knowledgePoints.find((item) => item.id === id), count }))
    .filter((item) => item.point)
  const sourceCounts = state.answers.reduce<Record<string, number>>((result, answer) => {
    const source = questionById.get(answer.questionId)?.sourceType ?? '未知来源'
    result[source] = (result[source] ?? 0) + 1
    return result
  }, {})
  const exploreCount = state.activities.filter((activity) => activity.type === 'explore').length
  const recite = reciteStats(reciteItems)
  const reciteReviewCount = state.activities.filter((activity) => activity.type === 'recite').length
  const pendingClassifications = collectPendingClassifications(state, { archiveItems: library.archiveItems, questionSets: library.questionSets, reciteItems, questions: allQuestions }).length
  const subjectRows = subjects.map((subject) => {
    const subjectQuestions = allQuestions.filter((question) => (question.subjectId ?? subjectForChapter(question.chapterId)) === subject.id)
    const answered = state.answers.filter((answer) => subjectQuestions.some((question) => question.id === answer.questionId))
    const wrong = answered.filter((answer) => !answer.correct).length
    const subjectRecite = reciteItems.filter((item) => item.subjectId === subject.id)
    const masteredRecite = subjectRecite.filter((item) => item.status === 'mastered').length
    return {
      subject,
      progress: subjectProgress(state, subject, knowledgePoints, allQuestions, reciteItems).progress,
      questions: subjectQuestions.length,
      wrongRate: answered.length ? Math.round((wrong / answered.length) * 100) : 0,
      reciteMastery: subjectRecite.length ? Math.round((masteredRecite / subjectRecite.length) * 100) : 0,
    }
  })
  const templateCoverage = subjectTemplates.map((template) => {
    const covered = template.subjectIds.filter((id) => subjects.some((subject) => subject.id === id && subject.enabled)).length
    return { code: template.examCode, covered, total: template.subjectIds.length, rate: Math.round((covered / template.subjectIds.length) * 100) }
  })

  return <div className="stack gap-lg">
    <section className="section-intro">
      <div>
        <p className="eyebrow">全部来自真实学习记录</p>
        <h2>用数据决定下一步，而不是制造压力。</h2>
        <p className="muted">暂无数据时保持空状态；作答、探索、背诵与任务完成后会自动更新。</p>
      </div>
      <div className="intro-count"><strong>{minutes}</strong><span>累计分钟</span></div>
    </section>

    <section className="metric-grid">
      <Metric label="累计刷题" value={`${state.answers.length} 题`} note="所有作答记录" icon={<CircleHelp />} tone="teal" />
      <Metric label="整体正确率" value={`${answerAccuracy(state)}%`} note={state.answers.length ? '基于真实作答' : '暂无作答'} icon={<Target />} tone="blue" />
      <Metric label="学习时长" value={`${Math.floor(minutes / 60)}h ${minutes % 60}m`} note="学习活动累计" icon={<Clock3 />} tone="amber" />
      <Metric label="背诵掌握率" value={`${recite.masteryRate}%`} note={`${recite.total} 个背诵项 · ${reciteReviewCount} 次复习 · ${exploreCount} 次探索`} icon={<BookOpen />} tone="coral" />
    </section>

    <div className="stats-grid">
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">科目掌握度</p><h3>知识点 + 题目 + 背诵综合评估</h3></div></div>
        <div className="chapter-bars">{subjectRows.map(({ subject, progress }) => <div className="chapter-bar" key={subject.id}>
          <div><span>{subject.name}</span><b>{progress}%</b></div>
          <div className="progress-track"><i style={{ width: `${progress}%`, background: subject.color }} /></div>
        </div>)}</div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">近 7 天</p><h3>学习投入</h3></div></div>
        {minutes ? <>
          <div className="weekly-chart">{weekly.map((day) => <div className="chart-col" key={day.date}>
            <div className="chart-bar" title={`${day.minutes} 分钟`} style={{ height: `${Math.max(4, day.minutes / maxMinutes * 100)}%` }} />
            <span>{day.date === today ? '今' : ['日', '一', '二', '三', '四', '五', '六'][new Date(`${day.date}T00:00:00`).getDay()]}</span>
          </div>)}</div>
          <div className="chart-caption"><span><i className="legend-dot" />学习分钟</span><strong>本周 {weekly.reduce((sum, day) => sum + day.minutes, 0)} 分钟</strong></div>
        </> : <div className="empty-state"><BarChart3 size={23} /><span>完成一次学习任务后生成趋势图。</span></div>}
      </section>
    </div>

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">科目画像</p><h3>刷题量、错题率、背诵掌握率</h3></div></div>
      <div className="subject-stat-grid">
        {subjectRows.map(({ subject, progress, questions: questionCount, wrongRate, reciteMastery }) => <article className="subject-stat-card" key={subject.id}>
          <span className="subject-dot" style={{ background: subject.color }} />
          <h4>{subject.name}</h4>
          <p>{subject.alias || subject.description || '个人科目'}</p>
          <div className="source-stats compact">
            <div><span>掌握度</span><strong>{progress}%</strong></div>
            <div><span>题量</span><strong>{questionCount} 题</strong></div>
            <div><span>错题率</span><strong>{wrongRate}%</strong></div>
            <div><span>背诵</span><strong>{reciteMastery}%</strong></div>
          </div>
        </article>)}
      </div>
    </section>

    <div className="insight-grid">
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">薄弱章节</p><h3>优先投入的方向</h3></div></div>
        <div className="insight-list">{weak.map(({ chapter, value }, index) => <div key={chapter.id}><span>{index + 1}</span><strong>{chapter.title}</strong><b>{value}%</b></div>)}</div>
      </section>
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">易错知识点</p><h3>建议安排复习</h3></div></div>
        {errorPoints.length ? <div className="insight-list">{errorPoints.map(({ point, count }, index) => point && <div key={point.id}><span>{index + 1}</span><strong>{point.title}</strong><b>{count} 次</b></div>)}</div> : <div className="empty-state compact"><Check size={20} /><span>暂无错题数据。</span></div>}
      </section>
    </div>

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">312/347 覆盖率</p><h3>当前启用科目覆盖推荐方案</h3></div></div>
      <div className="source-stats">
        {templateCoverage.map((item) => <div key={item.code}><span>{item.code} 推荐方案</span><strong>{item.rate}% · {item.covered}/{item.total}</strong></div>)}
        <div><span>待归类</span><strong>{pendingClassifications} 项</strong></div>
        {Object.entries(sourceCounts).map(([source, count]) => <div key={source}><span>{source}</span><strong>{count} 题</strong></div>)}
        <div><span>背诵项</span><strong>{recite.total} 个</strong></div>
        <div><span>已掌握</span><strong>{recite.mastered} 个</strong></div>
      </div>
    </section>
  </div>
}
