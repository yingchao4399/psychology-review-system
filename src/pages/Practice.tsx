import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, ChevronRight, CircleHelp, RotateCcw, X } from '../lucide-react'
import { chapters, questions } from '../content'
import { useLibrary } from '../hooks/useLibrary'
import { addActivity, completeMatchingTask } from '../domain/actions'
import { isDue, applyReview, createMistake } from '../domain/review'
import { activeSubjects, subjectForChapter } from '../domain/subjects'
import type { AnswerRecord } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

export function Practice({ state, update, today }: StudyPageProps) {
  const [params, setParams] = useSearchParams()
  const dueMode = params.get('mode') === 'due'
  const requestedQuestionId = params.get('question') || ''
  const [subjectFilter, setSubjectFilter] = useState(params.get('subject') ?? 'all')
  const [chapterFilter, setChapterFilter] = useState(params.get('chapter') ?? 'all')
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [sessionAnswers, setSessionAnswers] = useState(0)
  const [dueQueue, setDueQueue] = useState<string[]>(() => dueMode ? state.mistakes.filter((mistake) => isDue(mistake, today)).map((mistake) => mistake.questionId) : [])
  const library = useLibrary()
  const subjects = activeSubjects(state)
  const allQuestions = [...questions, ...library.questionSets.flatMap((set) => set.questions)].filter((question) => question.practiceReady !== false)
  const startedAt = useRef(Date.now())

  useEffect(() => {
    if (dueMode) setDueQueue(state.mistakes.filter((mistake) => isDue(mistake, today)).map((mistake) => mistake.questionId))
  }, [dueMode, state.mistakes, today])

  const dueIds = new Set(dueQueue)
  const available = allQuestions.filter((question) => {
    if (requestedQuestionId) return question.id === requestedQuestionId
    if (dueMode) return dueIds.has(question.id)
    const subjectId = question.subjectId ?? subjectForChapter(question.chapterId)
    return (subjectFilter === 'all' || subjectId === subjectFilter) && (chapterFilter === 'all' || question.chapterId === chapterFilter)
  })
  const question = available[index % Math.max(available.length, 1)]
  const subjectChapters = chapters.filter((chapter) => subjectFilter === 'all' || (chapter.subjectId ?? subjectForChapter(chapter.id)) === subjectFilter)

  const submit = () => {
    if (selected === null || !question || submitted) return
    const correct = selected === question.answer
    const now = new Date().toISOString()
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000))
    const answer: AnswerRecord = { id: `answer-${Date.now()}-${question.id}`, questionId: question.id, selected, correct, answeredAt: now, date: today, durationSeconds }
    update((current) => {
      const existing = current.mistakes.find((mistake) => mistake.questionId === question.id)
      let mistakes = current.mistakes
      if (existing) mistakes = current.mistakes.map((mistake) => mistake.questionId === question.id ? applyReview(mistake, correct, today, now) : mistake)
      else if (!correct) mistakes = [...current.mistakes, createMistake(question.id, today, now)]
      let next = { ...current, answers: [...current.answers, answer], mistakes }
      const subjectId = question.subjectId ?? subjectForChapter(question.chapterId)
      next = addActivity(next, { date: today, type: dueMode ? 'review' : 'practice', minutes: Math.max(1, Math.round(durationSeconds / 60)), subjectId, chapterId: question.chapterId, questionId: question.id })
      if (sessionAnswers + 1 >= 5) next = completeMatchingTask(next, today, dueMode ? 'review' : 'practice', dueMode ? undefined : question.chapterId)
      return next
    })
    setSessionAnswers((value) => value + 1)
    setSubmitted(true)
  }

  const next = () => {
    if (dueMode && question) { setDueQueue((queue) => queue.filter((id) => id !== question.id)); setIndex(0) }
    else setIndex((value) => value + 1)
    setSelected(null); setSubmitted(false); startedAt.current = Date.now()
  }
  const changeSubject = (value: string) => {
    setSubjectFilter(value); setChapterFilter('all'); setIndex(0); setSelected(null); setSubmitted(false)
    const nextParams: Record<string, string> = {}
    if (value !== 'all') nextParams.subject = value
    setParams(nextParams)
  }
  const changeChapter = (value: string) => {
    setChapterFilter(value); setIndex(0); setSelected(null); setSubmitted(false)
    const nextParams: Record<string, string> = {}
    if (subjectFilter !== 'all') nextParams.subject = subjectFilter
    if (value !== 'all') nextParams.chapter = value
    setParams(nextParams)
  }

  return <div className="stack gap-lg">
    <section className="section-intro"><div><p className="eyebrow">{dueMode ? '间隔复习 · 今日到期' : '科目化题库练习'}</p><h2>{dueMode ? '把到期错题重新拿下' : '用主动回忆检验真正掌握'}</h2><p className="muted">可按科目和模块筛选；连续完成 5 题可完成对应计划任务。</p></div><div className="practice-counter"><strong>{sessionAnswers}</strong><span>本次已答</span></div></section>
    <div className="practice-toolbar">
      <div className="filter-group"><label htmlFor="subject-filter">科目</label><select id="subject-filter" disabled={dueMode} value={subjectFilter} onChange={(event) => changeSubject(event.target.value)}><option value="all">全部科目</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></div>
      <div className="filter-group"><label htmlFor="chapter-filter">模块</label><select id="chapter-filter" disabled={dueMode} value={chapterFilter} onChange={(event) => changeChapter(event.target.value)}><option value="all">全部模块</option>{subjectChapters.map((chapter) => <option value={chapter.id} key={chapter.id}>{chapter.title}</option>)}</select></div>
      {dueMode ? <Link to="/practice" className="btn btn-secondary"><CircleHelp size={16} />返回普通练习</Link> : <Link to="/practice?mode=due" className="btn btn-secondary"><RotateCcw size={16} />今日到期错题</Link>}
    </div>
    {question ? <section className="panel question-panel">
      <div className="question-meta"><span className="tag tag-teal">单项选择</span><span>{question.difficulty}</span><span className="tag tag-soft">{question.frequency}</span><span className="question-chapter">{subjects.find((subject) => subject.id === (question.subjectId ?? subjectForChapter(question.chapterId)))?.name ?? '待归类'} · {chapters.find((chapter) => chapter.id === question.chapterId)?.title} · {question.sourceType}</span></div>
      <h3>{question.stem}</h3>
      <div className="options-list">{question.options.map((option, optionIndex) => <button key={`${question.id}-${optionIndex}`} className={`option ${selected === optionIndex ? 'selected' : ''} ${submitted && optionIndex === question.answer ? 'correct' : ''} ${submitted && selected === optionIndex && optionIndex !== question.answer ? 'wrong' : ''}`} onClick={() => !submitted && setSelected(optionIndex)}><span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span><span>{option}</span>{submitted && optionIndex === question.answer && <Check size={18} />}{submitted && selected === optionIndex && optionIndex !== question.answer && <X size={18} />}</button>)}</div>
      {submitted && <div className={`explanation ${selected === question.answer ? 'success' : 'error'}`}><div className="explanation-icon">{selected === question.answer ? <Check size={18} /> : <X size={18} />}</div><div><strong>{selected === question.answer ? '回答正确' : `正确答案：${String.fromCharCode(65 + question.answer)}`}</strong><p>{question.explanation}</p><div className="tag-row"><span className="tag tag-soft">{question.tags[0]}</span><span className="tag tag-soft">{question.sourceType}</span></div></div></div>}
      <div className="question-actions">{submitted ? <button className="btn btn-primary" onClick={next}>下一题 <ChevronRight size={16} /></button> : <button className="btn btn-primary" disabled={selected === null} onClick={submit}>提交答案 <Check size={16} /></button>}</div>
    </section> : <div className="empty-state panel"><Check size={24} /><span>{dueMode ? '今天没有到期错题，按计划学习新内容吧。' : '当前筛选下没有题目。'}</span></div>}
  </div>
}
