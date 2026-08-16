import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, FileText, Target } from '../lucide-react'
import { questions } from '../content'
import { subjectPlanCoverage } from '../domain/classification'
import { subjectTemplates, subjectsForExam } from '../domain/subjects'
import { noteDb, reciteItemDb } from '../indexedDb'
import { useLibrary } from '../hooks/useLibrary'
import type { ExamCode, Note, ReciteItem, StudySubject } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

export function Subjects({ state, update }: StudyPageProps) {
  const library = useLibrary()
  const [notes, setNotes] = useState<Note[]>([])
  const [reciteItems, setReciteItems] = useState<ReciteItem[]>([])
  const [selectedExam, setSelectedExam] = useState<ExamCode>(state.settings?.examCode === 'custom' ? '312' : state.settings?.examCode ?? '312')
  const [status, setStatus] = useState('')

  useEffect(() => {
    void Promise.all([noteDb.list(), reciteItemDb.list()]).then(([nextNotes, nextRecite]) => { setNotes(nextNotes); setReciteItems(nextRecite) }).catch(() => undefined)
  }, [])

  const template = subjectTemplates.find((item) => item.examCode === selectedExam) ?? subjectTemplates[0]
  const templateSubjects = subjectsForExam(selectedExam)
  const coverage = useMemo(() => subjectPlanCoverage(state, { archiveItems: library.archiveItems, questionSets: library.questionSets, notes, reciteItems, questions }, templateSubjects), [state, library.archiveItems, library.questionSets, notes, reciteItems, templateSubjects])
  const enabledCoverage = coverage.filter((item) => template.subjectIds.includes(item.subjectId))
  const overallCoverage = Math.round(enabledCoverage.reduce((sum, item) => sum + item.coverageRate, 0) / Math.max(1, enabledCoverage.length))
  const primary = state.institutions.find((institution) => institution.isPrimary)

  const applyTemplate = (examCode: ExamCode) => {
    const nextSubjects = subjectsForExam(examCode)
    update((current) => ({
      ...current,
      subjects: nextSubjects,
      settings: current.settings ? { ...current.settings, examCode, subjectPlanId: `template-${examCode}`, updatedAt: new Date().toISOString() } : current.settings,
      plans: {},
    }))
    setSelectedExam(examCode)
    setStatus(`已套用 ${examCode} 推荐科目，并清空旧计划以便重新生成。`)
  }

  const copyPersonalPlan = () => {
    const now = new Date().toISOString()
    const id = `personal-${selectedExam}-${Date.now()}`
    update((current) => ({
      ...current,
      subjectPlans: [...current.subjectPlans, { id, name: `${selectedExam} 个人科目方案`, examCode: selectedExam, subjectIds: current.subjects.filter((subject) => subject.enabled).map((subject) => subject.id), updatedAt: now }],
      settings: current.settings ? { ...current.settings, subjectPlanId: id, updatedAt: now } : current.settings,
    }))
    setStatus('已复制为个人方案，可继续在设置中编辑科目。')
  }

  const currentSubjects = state.subjects.length ? state.subjects : subjectsForExam(state.settings?.examCode ?? '312')
  const activeCount = currentSubjects.filter((subject) => subject.enabled).length
  const totalMinutes = currentSubjects.filter((subject) => subject.enabled).reduce((sum, subject) => sum + subject.estimatedMinutes, 0)

  return <div className="stack gap-lg">
    <section className="section-intro">
      <div><p className="eyebrow">备考方案</p><h2>把 312/347 推荐科目变成可执行的个人方案</h2><p className="muted">这里负责看整体科目覆盖率；设置页负责做具体增删改。</p></div>
      <div className="intro-count"><strong>{activeCount}</strong><span>个启用科目</span></div>
    </section>

    {status && <div className="api-feedback success"><Check size={14} />{status}</div>}

    <section className="panel subject-plan-hero">
      <div>
        <p className="eyebrow">当前方案</p>
        <h3>{state.settings?.subjectPlanId ?? '未指定方案'}</h3>
        <p className="muted">主目标院校：{primary ? `${primary.name} · ${primary.subjectPlanId ?? '未指定方案'}` : '暂未设置主目标院校'}</p>
      </div>
      <div className="source-stats compact">
        <div><span>启用科目</span><strong>{activeCount}</strong></div>
        <div><span>预计时长</span><strong>{Math.round(totalMinutes / 60)}h</strong></div>
        <div><span>{selectedExam} 覆盖率</span><strong>{overallCoverage}%</strong></div>
        <div><span>资料数</span><strong>{library.archiveItems.length}</strong></div>
      </div>
    </section>

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">推荐模板</p><h3>选择要诊断或套用的方案</h3></div><div className="subject-template-actions"><button className={`btn ${selectedExam === '312' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSelectedExam('312')}>查看 312</button><button className={`btn ${selectedExam === '347' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSelectedExam('347')}>查看 347</button><button className="btn btn-secondary" onClick={() => applyTemplate(selectedExam)}><Target size={15} />套用 {selectedExam}</button><button className="btn btn-secondary" onClick={copyPersonalPlan}><FileText size={15} />复制为个人方案</button></div></div>
      <div className="subject-plan-grid">{enabledCoverage.map((row) => {
        const subject = templateSubjects.find((item) => item.id === row.subjectId) as StudySubject
        return <article className="subject-plan-card" key={row.subjectId}>
          <span className="subject-dot" style={{ background: subject.color }} />
          <h4>{row.subjectName}</h4>
          <p>{subject.description}</p>
          <div className="progress-track"><i style={{ width: `${row.coverageRate}%`, background: subject.color }} /></div>
          <div className="source-stats compact">
            <div><span>题库</span><strong>{row.questionCount}</strong></div>
            <div><span>笔记</span><strong>{row.noteCount}</strong></div>
            <div><span>资料</span><strong>{row.archiveCount}</strong></div>
            <div><span>错题</span><strong>{row.mistakeCount}</strong></div>
          </div>
          <div className="tag-row">{row.warnings.length ? row.warnings.map((warning) => <span className="tag tag-coral" key={warning}>{warning}</span>) : <span className="tag tag-teal">覆盖良好</span>}</div>
        </article>
      })}</div>
    </section>

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">当前启用科目</p><h3>你的个人科目表</h3></div></div>
      <div className="subject-summary-strip">{currentSubjects.filter((subject) => subject.enabled).map((subject) => <span key={subject.id}><BookOpen size={12} /> {subject.name}</span>)}</div>
    </section>
  </div>
}
