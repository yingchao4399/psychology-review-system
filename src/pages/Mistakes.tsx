import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Brain, Check, ChevronRight, Image, Plus, RotateCcw, Trash2, Upload, X, XCircle } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { useLibrary } from '../hooks/useLibrary'
import { archiveDb, attachmentDb } from '../indexedDb'
import { addActivity } from '../domain/actions'
import { applyReview, createMistake, isDue } from '../domain/review'
import { activeSubjects, subjectForChapter, subjectName } from '../domain/subjects'
import { deleteManualQuestion, isManualMistakeQuestion, MANUAL_MISTAKE_SET_ID, putManualQuestion } from '../manualMistakes'
import type { MistakeAnalysisResult, MistakeAttachment, MistakeRecord, MistakeStatus, Question } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

const labels: Record<MistakeStatus, string> = { learning: '待学习', reviewing: '复习中', mastered: '已掌握' }
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const imageLimit = 10 * 1024 * 1024

interface MistakeItem {
  mistake: MistakeRecord
  question: Question
  number: number
}

interface ManualForm {
  subjectId: string
  chapterId: string
  knowledgePointId: string
  stem: string
  options: string[]
  answer: string
  manualAnswer: string
  explanation: string
  userNote: string
  files: File[]
}

const emptyManualForm = (): ManualForm => ({
  subjectId: subjectForChapter(chapters[0]?.id ?? 'intro'),
  chapterId: chapters[0]?.id ?? 'intro',
  knowledgePointId: '',
  stem: '',
  options: ['', '', '', ''],
  answer: '',
  manualAnswer: '',
  explanation: '',
  userNote: '',
  files: [],
})

export function Mistakes({ state, update, today }: StudyPageProps) {
  const [filter, setFilter] = useState<'all' | 'due' | MistakeStatus>('due')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [adding, setAdding] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const library = useLibrary()
  const subjects = activeSubjects(state)
  const allQuestions = useMemo(() => [...questions, ...library.questionSets.flatMap((set) => set.questions)], [library.questionSets])
  const questionById = useMemo(() => new Map(allQuestions.map((question) => [question.id, question])), [allQuestions])
  const numberById = useMemo(() => new Map([...state.mistakes].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((mistake, index) => [mistake.questionId, index + 1])), [state.mistakes])
  const items: MistakeItem[] = state.mistakes
    .map((mistake) => ({ mistake, question: questionById.get(mistake.questionId), number: numberById.get(mistake.questionId) ?? 0 }))
    .filter((item): item is MistakeItem => Boolean(item.question))
  const list = items.filter(({ mistake, question }) => {
    const statusMatch = filter === 'all' || filter === 'due' ? filter === 'all' || isDue(mistake, today) : mistake.status === filter
    const subjectMatch = subjectFilter === 'all' || (question.subjectId ?? subjectForChapter(question.chapterId)) === subjectFilter
    return statusMatch && subjectMatch
  })
  const selected = selectedId ? items.find((item) => item.question.id === selectedId) ?? null : null
  const dueCount = state.mistakes.filter((mistake) => isDue(mistake, today)).length
  const duePracticeCount = items.filter(({ mistake, question }) => isDue(mistake, today) && question.practiceReady !== false).length

  const closeDetail = () => setSelectedId(null)

  return <div className="stack gap-lg mistake-page">
    <section className="section-intro">
      <div><p className="eyebrow">1 · 3 · 7 · 14 天间隔</p><h2>错题不是负担，是下一次得分的线索</h2><p className="muted">答错会回到第 1 阶段；连续三次按期答对并完成 7 天阶段后进入已掌握。</p></div>
      <div className="intro-count"><strong>{dueCount}</strong><span>今日到期</span></div>
    </section>
    <div className="mistake-toolbar">
      <div className="tabs">{([['due', '今日到期'], ['learning', '待学习'], ['reviewing', '复习中'], ['mastered', '已掌握'], ['all', '全部']] as const).map(([value, label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} aria-label="按科目筛选错题"><option value="all">全部科目</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select>
      {duePracticeCount > 0 && <Link to="/practice?mode=due" className="btn btn-primary"><RotateCcw size={15} />开始到期复习</Link>}
    </div>
    {list.length ? <section className="panel mistake-list">{list.map((item) => <MistakeCard key={item.question.id} item={item} attachments={library.attachments.filter((attachment) => attachment.mistakeQuestionId === item.question.id)} today={today} onOpen={() => setSelectedId(item.question.id)} />)}</section> : <div className="empty-state panel"><Check size={24} /><span>{filter === 'due' ? '今天没有到期错题。' : '当前分类下没有错题。'}</span></div>}
    <button className="floating-add-mistake" onClick={() => setAdding(true)} aria-label="添加错题"><Plus size={18} /><span>添加错题</span></button>
    {adding && <AddMistakeDialog subjects={subjects} today={today} update={update} refresh={library.refresh} onClose={() => setAdding(false)} />}
    {selected && <MistakeDetailDialog subjects={subjects} item={selected} attachments={library.attachments.filter((attachment) => attachment.mistakeQuestionId === selected.question.id)} today={today} update={update} refresh={library.refresh} onClose={closeDetail} />}
  </div>
}

function MistakeCard({ item, attachments, today, onOpen }: { item: MistakeItem; attachments: MistakeAttachment[]; today: string; onOpen: () => void }) {
  const { question, mistake, number } = item
  const ready = question.practiceReady !== false
  return <article className="mistake-card mistake-card-clickable" onClick={onOpen}>
    <div className={`mistake-card-icon ${mistake.status === 'mastered' ? 'mastered' : ''}`}>{mistake.status === 'mastered' ? <Check size={18} /> : <XCircle size={18} />}</div>
    <div className="mistake-card-content">
      <div className="mistake-card-meta"><span className="mistake-number">错题 {String(number).padStart(3, '0')}</span><span>{chapters.find((chapter) => chapter.id === question.chapterId)?.title}</span><span>·</span><span>{question.tags[0] ?? '手工错题'}</span><span className={`status-pill status-${mistake.status}`}>{labels[mistake.status]}</span></div>
      <h3>{question.stem}</h3>
      <p>{ready ? <><b>答案：</b>{question.options[question.answer]}。{question.explanation}</> : <><b>电子归档：</b>{question.manualAnswer || question.userNote || '待补充选项和答案后进入选择题练习。'}</>}</p>
      <div className="review-meta"><span>当前阶段：{mistake.status === 'mastered' ? '已完成' : `${Math.min(mistake.reviewStage + 1, 4)}/4`}</span><span>连续答对：{mistake.consecutiveCorrect} 次</span><span>{mistake.nextReviewDate ? `下次复习：${mistake.nextReviewDate}` : '已完成间隔复习'}</span><span>图片：{attachments.length} 张</span></div>
      <div className="mistake-card-actions" onClick={(event) => event.stopPropagation()}><button className="text-link" onClick={onOpen}>查看详情 <ChevronRight size={15} /></button>{ready && <Link to={`/practice?${isDue(mistake, today) ? 'mode=due' : `chapter=${question.chapterId}`}`} className="text-link">重新练习 <ChevronRight size={15} /></Link>}</div>
    </div>
  </article>
}

function AddMistakeDialog({ subjects, today, update, refresh, onClose }: { subjects: ReturnType<typeof activeSubjects>; today: string; update: StudyPageProps['update']; refresh: () => Promise<void>; onClose: () => void }) {
  const [form, setForm] = useState<ManualForm>(emptyManualForm)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const points = knowledgePoints.filter((point) => point.chapterId === form.chapterId)

  const save = async () => {
    const validation = validateManualForm(form)
    if (validation) { setError(validation); return }
    setSaving(true); setError('')
    const now = new Date().toISOString()
    const questionId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const question = makeManualQuestion(questionId, form)
    const archiveIds: string[] = []
    const attachmentIds: string[] = []
    try {
      await putManualQuestion(question)
      for (const file of form.files) {
        const archiveId = `archive-mistake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        const attachmentId = `attachment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        await archiveDb.put({ id: archiveId, name: file.name, mimeType: file.type, size: file.size, createdAt: new Date().toISOString(), folder: '错题图片', tags: ['错题', '手工录入'], chapterId: question.chapterId, subjectId: question.subjectId, mistakeQuestionId: questionId, blob: file })
        archiveIds.push(archiveId)
        await attachmentDb.put({ id: attachmentId, mistakeQuestionId: questionId, archiveItemId: archiveId, createdAt: new Date().toISOString() })
        attachmentIds.push(attachmentId)
      }
      update((current) => ({ ...current, mistakes: [...current.mistakes, createMistake(questionId, today, now)] }))
      await refresh()
      onClose()
    } catch (reason) {
      await Promise.allSettled([...attachmentIds.map((id) => attachmentDb.delete(id)), ...archiveIds.map((id) => archiveDb.delete(id)), deleteManualQuestion(questionId)])
      setError(reason instanceof Error ? reason.message : '保存错题失败，已撤回本次写入')
    } finally {
      setSaving(false)
    }
  }

  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <section className="settings-dialog mistake-dialog">
      <div className="dialog-head"><div><p className="eyebrow">独立录入</p><h2>添加错题</h2></div><button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button></div>
      <ManualQuestionForm form={form} subjects={subjects} points={points} onChange={setForm} />
      {error && <div className="form-error"><X size={15} />{error}</div>}
      <div className="question-actions"><button className="btn btn-secondary" onClick={onClose}>取消</button><button className="btn btn-primary" disabled={saving} onClick={save}><Check size={15} />{saving ? '保存中…' : '保存错题'}</button></div>
    </section>
  </div>
}

function MistakeDetailDialog({ subjects, item, attachments, today, update, refresh, onClose }: { subjects: ReturnType<typeof activeSubjects>; item: MistakeItem; attachments: MistakeAttachment[]; today: string; update: StudyPageProps['update']; refresh: () => Promise<void>; onClose: () => void }) {
  const [error, setError] = useState('')
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, MistakeAnalysisResult>>({})
  const [edit, setEdit] = useState<ManualForm>(() => formFromQuestion(item.question))
  const [savingEdit, setSavingEdit] = useState(false)
  const manual = isManualMistakeQuestion(item.question)
  const ready = item.question.practiceReady !== false
  const points = knowledgePoints.filter((point) => point.chapterId === edit.chapterId)

  useEffect(() => { setEdit(formFromQuestion(item.question)); setError(''); setDrafts({}) }, [item.question.id])

  const upload = async (files: FileList | null) => {
    const selected = Array.from(files ?? [])
    const validation = validateImages(selected)
    if (validation) { setError(validation); return }
    setError('')
    try {
      for (const file of selected) {
        const archiveId = `archive-mistake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        const attachmentId = `attachment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        await archiveDb.put({ id: archiveId, name: file.name, mimeType: file.type, size: file.size, createdAt: new Date().toISOString(), folder: '错题图片', tags: ['错题'], chapterId: item.question.chapterId, subjectId: item.question.subjectId ?? subjectForChapter(item.question.chapterId), mistakeQuestionId: item.question.id, blob: file })
        await attachmentDb.put({ id: attachmentId, mistakeQuestionId: item.question.id, archiveItemId: archiveId, createdAt: new Date().toISOString() })
      }
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '图片保存失败')
    }
  }

  const removeAttachment = async (attachment: MistakeAttachment) => {
    if (!window.confirm('删除这张错题图片吗？')) return
    await attachmentDb.delete(attachment.id)
    await archiveDb.delete(attachment.archiveItemId)
    await refresh()
  }

  const analyze = async (attachment: MistakeAttachment) => {
    if (!window.confirm('图片将发送给已配置的视觉模型分析，是否继续？')) return
    setAnalyzing(attachment.id); setError('')
    try {
      const item = await archiveDb.get(attachment.archiveItemId)
      if (!item) throw new Error('找不到原始图片')
      const form = new FormData(); form.append('file', item.blob, item.name)
      const response = await fetch('/api/analyze-mistake', { method: 'POST', body: form })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || '智能分析失败')
      setDrafts((current) => ({ ...current, [attachment.id]: payload }))
    } catch (reason) { setError(reason instanceof Error ? reason.message : '智能分析失败') } finally { setAnalyzing(null) }
  }

  const saveAnalysis = async (attachment: MistakeAttachment) => {
    const analysis = drafts[attachment.id] || attachment.analysis
    if (!analysis) return
    await attachmentDb.put({ ...attachment, analysis })
    if (manual) {
      const next = {
        ...item.question,
        stem: item.question.stem || analysis.recognizedText || '图片错题（待补充题干）',
        explanation: item.question.explanation || analysis.explanation,
        manualAnswer: item.question.manualAnswer || analysis.correctAnswer,
        userNote: [item.question.userNote, analysis.reviewAdvice].filter(Boolean).join('\n'),
      }
      await putManualQuestion(next)
    }
    await refresh()
  }

  const saveQuestion = async () => {
    if (!manual) return
    const validation = validateManualForm({ ...edit, files: [] }, true)
    if (validation) { setError(validation); return }
    setSavingEdit(true); setError('')
    try {
      await putManualQuestion({ ...item.question, ...makeManualQuestion(item.question.id, edit), questionSetId: MANUAL_MISTAKE_SET_ID })
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存题目信息失败')
    } finally {
      setSavingEdit(false)
    }
  }

  const reviewManual = (correct: boolean) => {
    const now = new Date().toISOString()
    update((current) => {
      const next = { ...current, mistakes: current.mistakes.map((mistake) => mistake.questionId === item.question.id ? applyReview(mistake, correct, today, now) : mistake) }
      return addActivity(next, { date: today, type: 'review', minutes: 1, chapterId: item.question.chapterId, subjectId: item.question.subjectId ?? subjectForChapter(item.question.chapterId), questionId: item.question.id })
    })
  }

  const removeMistake = async () => {
    if (!window.confirm('删除这道错题吗？相关错题图片也会一起删除。')) return
    const linked = attachments
    await Promise.allSettled(linked.map((attachment) => attachmentDb.delete(attachment.id)))
    await Promise.allSettled(linked.map((attachment) => archiveDb.delete(attachment.archiveItemId)))
    if (manual) await deleteManualQuestion(item.question.id)
    update((current) => ({ ...current, mistakes: current.mistakes.filter((mistake) => mistake.questionId !== item.question.id), answers: current.answers.filter((answer) => answer.questionId !== item.question.id) }))
    await refresh()
    onClose()
  }

  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <section className="settings-dialog mistake-dialog mistake-detail-dialog">
      <div className="dialog-head"><div><p className="eyebrow">错题 {String(item.number).padStart(3, '0')}</p><h2>错题详情</h2></div><button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button></div>
      <div className="detail-summary">
        <span className={`status-pill status-${item.mistake.status}`}>{labels[item.mistake.status]}</span>
        <span>{subjectName(subjects, item.question.subjectId ?? subjectForChapter(item.question.chapterId))}</span>
        <span>{chapters.find((chapter) => chapter.id === item.question.chapterId)?.title}</span>
        <span>{ready ? '可练习' : '电子归档'}</span>
      </div>
      {manual ? <div className="manual-edit-block"><ManualQuestionForm form={edit} subjects={subjects} points={points} hideFiles onChange={setEdit} /><button className="btn btn-secondary" disabled={savingEdit} onClick={saveQuestion}><Check size={15} />{savingEdit ? '保存中…' : '保存题目信息'}</button></div> : <BuiltInQuestionDetail question={item.question} />}
      <div className="review-meta detail-review-meta"><span>当前阶段：{item.mistake.status === 'mastered' ? '已完成' : `${Math.min(item.mistake.reviewStage + 1, 4)}/4`}</span><span>连续答对：{item.mistake.consecutiveCorrect} 次</span><span>{item.mistake.nextReviewDate ? `下次复习：${item.mistake.nextReviewDate}` : '已完成间隔复习'}</span></div>
      {!ready && <div className="manual-review-actions"><button className="btn btn-secondary" onClick={() => reviewManual(false)}>仍未掌握</button><button className="btn btn-primary" onClick={() => reviewManual(true)}><Check size={15} />本次已掌握</button></div>}
      <section className="mistake-media detail-media">
        <div className="media-head"><span><Image size={15} />错题图片 · {attachments.length}</span><label className="text-link media-upload"><Upload size={14} />添加图片<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => upload(event.target.files)} /></label></div>
        {error && <div className="media-error"><X size={13} />{error}</div>}
        {attachments.length ? attachments.map((attachment) => <div className="attachment-row" key={attachment.id}><AttachmentPreview attachment={attachment} /><div className="attachment-actions"><button className="btn btn-secondary" disabled={analyzing === attachment.id} onClick={() => analyze(attachment)}><Brain size={14} />{analyzing === attachment.id ? '分析中…' : attachment.analysis ? '重新分析' : '智能分析'}</button><button className="btn btn-subtle" disabled={!drafts[attachment.id] && !attachment.analysis} onClick={() => saveAnalysis(attachment)}>保存分析</button><button className="btn btn-danger" onClick={() => removeAttachment(attachment)}><Trash2 size={14} />删除图片</button></div>{(drafts[attachment.id] || attachment.analysis) && <AnalysisEditor value={drafts[attachment.id] || attachment.analysis!} onChange={(value) => setDrafts((current) => ({ ...current, [attachment.id]: value }))} />}</div>) : <div className="empty-state compact">暂无图片附件</div>}
      </section>
      <div className="question-actions"><button className="btn btn-danger" onClick={removeMistake}><Trash2 size={15} />删除错题</button>{ready && <Link to={`/practice?${isDue(item.mistake, today) ? 'mode=due' : `chapter=${item.question.chapterId}`}`} className="btn btn-primary">重新练习 <ChevronRight size={15} /></Link>}</div>
    </section>
  </div>
}

function ManualQuestionForm({ form, subjects, points, hideFiles = false, onChange }: { form: ManualForm; subjects: ReturnType<typeof activeSubjects>; points: typeof knowledgePoints; hideFiles?: boolean; onChange: (form: ManualForm) => void }) {
  const patch = (next: Partial<ManualForm>) => onChange({ ...form, ...next })
  const updateOption = (index: number, value: string) => patch({ options: form.options.map((option, optionIndex) => optionIndex === index ? value : option) })
  const moduleOptions = chapters.filter((chapter) => subjectForChapter(chapter.id) === form.subjectId)
  return <div className="settings-form manual-question-form">
    <div className="form-grid"><label><span>科目</span><select value={form.subjectId} onChange={(event) => {
      const nextSubjectId = event.target.value
      const firstChapter = chapters.find((chapter) => subjectForChapter(chapter.id) === nextSubjectId)?.id ?? form.chapterId
      patch({ subjectId: nextSubjectId, chapterId: firstChapter, knowledgePointId: '' })
    }}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label><label><span>模块 / 章节</span><select value={form.chapterId} onChange={(event) => patch({ chapterId: event.target.value, subjectId: subjectForChapter(event.target.value), knowledgePointId: '' })}>{moduleOptions.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select></label><label><span>知识点</span><select value={form.knowledgePointId} onChange={(event) => patch({ knowledgePointId: event.target.value })}><option value="">暂不指定</option>{points.map((point) => <option key={point.id} value={point.id}>{point.title}</option>)}</select></label></div>
    <label><span>题干</span><textarea value={form.stem} onChange={(event) => patch({ stem: event.target.value })} placeholder="可以先留空，用图片归档，之后再补充。" /></label>
    <div className="manual-options-grid">{form.options.map((option, index) => <label key={index}><span>选项 {String.fromCharCode(65 + index)}</span><input value={option} onChange={(event) => updateOption(index, event.target.value)} /></label>)}</div>
    <div className="form-grid"><label><span>正确选项</span><select value={form.answer} onChange={(event) => patch({ answer: event.target.value })}><option value="">暂不指定</option>{['A', 'B', 'C', 'D'].map((letter, index) => <option key={letter} value={String(index)}>{letter}</option>)}</select></label><label><span>文字答案</span><input value={form.manualAnswer} onChange={(event) => patch({ manualAnswer: event.target.value })} placeholder="非选择题或图片题答案" /></label></div>
    <label><span>解析</span><textarea value={form.explanation} onChange={(event) => patch({ explanation: event.target.value })} /></label>
    <label><span>个人备注</span><textarea value={form.userNote} onChange={(event) => patch({ userNote: event.target.value })} /></label>
    {!hideFiles && <label className="manual-upload"><span>错题图片</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => patch({ files: Array.from(event.target.files ?? []) })} /><small>{form.files.length ? `已选择 ${form.files.length} 张` : '支持 JPEG、PNG、WebP，每张不超过 10MB'}</small></label>}
  </div>
}

function BuiltInQuestionDetail({ question }: { question: Question }) {
  return <div className="built-in-detail"><h3>{question.stem}</h3><p><b>答案：</b>{question.options[question.answer]}</p><p><b>解析：</b>{question.explanation}</p><div className="tag-row"><span className="tag tag-soft">{question.tags[0]}</span><span className="tag tag-soft">{question.sourceType}</span></div></div>
}

function AttachmentPreview({ attachment }: { attachment: MistakeAttachment }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let currentUrl = ''; void archiveDb.get(attachment.archiveItemId).then((item) => { if (item) { currentUrl = URL.createObjectURL(item.blob); setUrl(currentUrl) } }); return () => { if (currentUrl) URL.revokeObjectURL(currentUrl) } }, [attachment.archiveItemId])
  return <div className="attachment-preview">{url ? <img src={url} alt="错题附件" /> : <span>读取图片…</span>}</div>
}

function AnalysisEditor({ value, onChange }: { value: MistakeAnalysisResult; onChange: (value: MistakeAnalysisResult) => void }) {
  const patch = (key: keyof MistakeAnalysisResult, next: string) => onChange({ ...value, [key]: next })
  return <div className="analysis-editor"><label><span>识别题干</span><textarea value={value.recognizedText} onChange={(event) => patch('recognizedText', event.target.value)} /></label><label><span>错误类型</span><input value={value.errorType} onChange={(event) => patch('errorType', event.target.value)} /></label><label><span>解析</span><textarea value={value.explanation} onChange={(event) => patch('explanation', event.target.value)} /></label><label><span>复习建议</span><textarea value={value.reviewAdvice} onChange={(event) => patch('reviewAdvice', event.target.value)} /></label></div>
}

function formFromQuestion(question: Question): ManualForm {
  return {
    subjectId: question.subjectId ?? subjectForChapter(question.chapterId),
    chapterId: question.chapterId,
    knowledgePointId: question.knowledgePointId.startsWith('manual-kp-') ? '' : question.knowledgePointId,
    stem: question.stem === '图片错题（待补充题干）' ? '' : question.stem,
    options: [...question.options, '', '', '', ''].slice(0, 4),
    answer: question.practiceReady === false ? '' : String(question.answer),
    manualAnswer: question.manualAnswer ?? '',
    explanation: question.explanation ?? '',
    userNote: question.userNote ?? '',
    files: [],
  }
}

function makeManualQuestion(id: string, form: ManualForm): Question {
  const options = form.options.map((option) => option.trim())
  const completeOptions = options.every(Boolean)
  const answer = Number(form.answer)
  const practiceReady = completeOptions && Number.isInteger(answer) && answer >= 0 && answer < 4
  const knowledgePointId = form.knowledgePointId || `manual-kp-${id}`
  return {
    id,
    chapterId: form.chapterId,
    subjectId: form.subjectId || subjectForChapter(form.chapterId),
    knowledgePointId,
    type: 'single',
    stem: form.stem.trim() || '图片错题（待补充题干）',
    options,
    answer: practiceReady ? answer : 0,
    explanation: form.explanation.trim() || '暂无解析，请在错题详情中补充。',
    tags: [knowledgePoints.find((point) => point.id === knowledgePointId)?.title ?? '手工错题'],
    difficulty: '基础',
    frequency: '了解',
    sourceType: '用户录入',
    questionSetId: MANUAL_MISTAKE_SET_ID,
    practiceReady,
    manualAnswer: form.manualAnswer.trim(),
    userNote: form.userNote.trim(),
  }
}

function validateManualForm(form: ManualForm, editing = false): string {
  if (!form.chapterId) return '请选择章节'
  if (!form.stem.trim() && !editing && form.files.length === 0) return '请填写题干或至少上传一张图片'
  const imageError = validateImages(form.files)
  if (imageError) return imageError
  const filledOptions = form.options.filter((option) => option.trim()).length
  if (filledOptions > 0 && filledOptions < 4) return '选择题选项需要 A-D 全部填写，或者全部留空'
  if (filledOptions === 4 && form.answer === '') return '选项完整时请选择正确选项'
  return ''
}

function validateImages(files: File[]): string {
  for (const file of files) {
    if (!imageTypes.has(file.type)) return '错题图片只支持 JPEG、PNG、WebP'
    if (file.size > imageLimit) return '单张错题图片不能超过 10MB'
  }
  return ''
}
