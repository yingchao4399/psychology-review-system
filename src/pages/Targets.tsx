import { useState } from 'react'
import { BookOpen, ExternalLink, Plus, Star, Trash2 } from '../lucide-react'
import type { StudyPageProps } from '../components/pageTypes'
import { defaultExamCode, examCodeLabel, trackLabel } from '../domain/exam'
import { subjectTemplates } from '../domain/subjects'
import type { BookRecommendation, ExamCode, InstitutionProfile, ProgramType } from '../types'

function id(prefix: string) { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }

export function Targets({ state, update }: StudyPageProps) {
  const [name, setName] = useState('')
  const [programType, setProgramType] = useState<ProgramType>('学硕')
  const [examCode, setExamCode] = useState<ExamCode>('312')
  const [subjectPlanId, setSubjectPlanId] = useState(state.settings?.subjectPlanId ?? 'template-312')
  const [customExamCode, setCustomExamCode] = useState('')
  const [officialUrl, setOfficialUrl] = useState('')
  const [note, setNote] = useState('')

  const addInstitution = () => {
    if (!name.trim()) return
    if (examCode === 'custom' && !customExamCode.trim()) return
    const institution: InstitutionProfile = { id: id('institution'), name: name.trim(), programType, examCode, customExamCode: examCode === 'custom' ? customExamCode.trim() : undefined, subjectPlanId, officialUrl: officialUrl.trim(), note: note.trim(), isPrimary: state.institutions.length === 0, books: [] }
    update((current) => ({ ...current, institutions: [...current.institutions, institution] }))
    setName(''); setOfficialUrl(''); setNote(''); setCustomExamCode('')
  }
  const setPrimary = (institutionId: string) => update((current) => ({ ...current, institutions: current.institutions.map((institution) => ({ ...institution, isPrimary: institution.id === institutionId })) }))
  const remove = (institutionId: string) => { if (window.confirm('删除这个目标院校及其书目吗？')) update((current) => ({ ...current, institutions: current.institutions.filter((institution) => institution.id !== institutionId) })) }
  const edit = (institution: InstitutionProfile) => {
    const nextName = window.prompt('院校名称', institution.name)
    if (!nextName?.trim()) return
    const nextProgramType = window.prompt('培养类型（学硕或专硕）', institution.programType)
    if (nextProgramType !== '学硕' && nextProgramType !== '专硕') {
      window.alert('培养类型只能填写“学硕”或“专硕”。')
      return
    }
    const currentExam = examCodeLabel(institution.examCode, institution.customExamCode)
    const nextExamCode = window.prompt('考试代码（312、347 或自定义）', currentExam) ?? currentExam
    const normalizedExamCode: ExamCode = nextExamCode === '312' || nextExamCode === '347' ? nextExamCode : 'custom'
    const nextUrl = window.prompt('官网链接（可留空）', institution.officialUrl ?? '') ?? institution.officialUrl
    const nextNote = window.prompt('备注（可留空）', institution.note ?? '') ?? institution.note
    const nextSubjectPlanId = window.prompt('科目方案 ID（template-312、template-347 或个人方案 ID）', institution.subjectPlanId ?? `template-${normalizedExamCode === 'custom' ? '312' : normalizedExamCode}`) ?? institution.subjectPlanId
    update((current) => ({ ...current, institutions: current.institutions.map((item) => item.id === institution.id ? { ...item, name: nextName.trim(), programType: nextProgramType, examCode: normalizedExamCode, customExamCode: normalizedExamCode === 'custom' ? nextExamCode.trim() : undefined, subjectPlanId: nextSubjectPlanId, officialUrl: nextUrl, note: nextNote } : item) }))
  }
  const addBook = (institutionId: string) => {
    const title = window.prompt('书名')
    if (!title?.trim()) return
    const author = window.prompt('作者', '') ?? ''
    const publisher = window.prompt('出版社（可留空）', '') ?? ''
    const url = window.prompt('书目链接（可留空）', '') ?? ''
    const note = window.prompt('备注（可留空）', '') ?? ''
    const book: BookRecommendation = { id: id('book'), title: title.trim(), author, publisher, url, note, status: '未开始' }
    update((current) => ({ ...current, institutions: current.institutions.map((item) => item.id === institutionId ? { ...item, books: [...item.books, book] } : item) }))
  }
  const updateBook = (institutionId: string, bookId: string, patch: Partial<BookRecommendation>) => update((current) => ({ ...current, institutions: current.institutions.map((item) => item.id === institutionId ? { ...item, books: item.books.map((book) => book.id === bookId ? { ...book, ...patch } : book) } : item) }))
  const editBook = (institutionId: string, book: BookRecommendation) => {
    const title = window.prompt('书名', book.title)
    if (!title?.trim()) return
    const author = window.prompt('作者', book.author) ?? book.author
    const publisher = window.prompt('出版社', book.publisher ?? '') ?? book.publisher
    const url = window.prompt('书目链接（可留空）', book.url ?? '') ?? book.url
    const note = window.prompt('备注（可留空）', book.note ?? '') ?? book.note
    updateBook(institutionId, book.id, { title: title.trim(), author, publisher, url, note })
  }
  const removeBook = (institutionId: string, bookId: string) => update((current) => ({ ...current, institutions: current.institutions.map((item) => item.id === institutionId ? { ...item, books: item.books.filter((book) => book.id !== bookId) } : item) }))

  const changeProgramType = (value: ProgramType) => {
    setProgramType(value)
    const nextExamCode = defaultExamCode(value)
    setExamCode(nextExamCode)
    setSubjectPlanId(`template-${nextExamCode}`)
  }

  const planOptions = [...subjectTemplates.map((template) => ({ id: template.id, name: template.name })), ...state.subjectPlans.map((plan) => ({ id: plan.id, name: plan.name }))]
  const planName = (planId?: string) => planOptions.find((plan) => plan.id === planId)?.name ?? '未指定方案'

  return <div className="stack gap-lg"><section className="section-intro"><div><p className="eyebrow">择校与书目</p><h2>把目标放在每天看得见的地方</h2><p className="muted">可以维护多个候选院校，并设置一个主目标。每个院校可单独设置 312、347 或自定义考试代码与科目方案。</p></div><div className="intro-count"><strong>{state.institutions.length}</strong><span>个目标</span></div></section><section className="panel target-add"><div className="panel-heading"><div><p className="eyebrow">新增目标</p><h3>建立院校档案</h3></div></div><div className="target-form target-form-wide"><label><span>院校名称</span><input placeholder="例如：北京师范大学" value={name} onChange={(event) => setName(event.target.value)} /></label><label><span>类型</span><select value={programType} onChange={(event) => changeProgramType(event.target.value as ProgramType)}><option>学硕</option><option>专硕</option></select></label><label><span>考试代码</span><select value={examCode} onChange={(event) => { const next = event.target.value as ExamCode; setExamCode(next); if (next === '312' || next === '347') setSubjectPlanId(`template-${next}`) }}><option value="312">312</option><option value="347">347</option><option value="custom">自定义</option></select></label>{examCode === 'custom' && <label><span>自定义</span><input placeholder="自命题代码" value={customExamCode} onChange={(event) => setCustomExamCode(event.target.value)} /></label>}<label><span>科目方案</span><select value={subjectPlanId} onChange={(event) => setSubjectPlanId(event.target.value)}>{planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select></label><label><span>官网链接</span><input type="url" placeholder="https://" value={officialUrl} onChange={(event) => setOfficialUrl(event.target.value)} /></label><label><span>备注</span><input placeholder="分数线、招生人数等" value={note} onChange={(event) => setNote(event.target.value)} /></label><button className="btn btn-primary" onClick={addInstitution}><Plus size={16} />添加院校</button></div></section>{state.institutions.length ? <div className="target-grid">{state.institutions.map((institution) => <section className={`panel target-card ${institution.isPrimary ? 'primary-target' : ''}`} key={institution.id}><div className="target-card-head"><div><div className="target-title"><h3>{institution.name}</h3>{institution.isPrimary && <span className="tag tag-teal"><Star size={11} />主目标</span>}</div><span className="tag tag-soft">{trackLabel(institution.programType, institution.examCode, institution.customExamCode)}</span><span className="tag tag-teal">{planName(institution.subjectPlanId)}</span></div><div className="target-actions"><button className="icon-btn" onClick={() => setPrimary(institution.id)} aria-label="设为主目标"><Star size={16} /></button><button className="icon-btn" onClick={() => edit(institution)} aria-label="编辑院校"><BookOpen size={16} /></button><button className="icon-btn" onClick={() => remove(institution.id)} aria-label="删除院校"><Trash2 size={16} /></button></div></div>{institution.note && <p className="target-note">{institution.note}</p>}{institution.officialUrl && <a className="target-link" href={institution.officialUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />访问院校官网</a>}<div className="books-section"><div className="books-head"><span><BookOpen size={15} />推荐书目 · {institution.books.length}</span><button className="text-link" onClick={() => addBook(institution.id)}><Plus size={14} />添加书目</button></div>{institution.books.length ? <div className="book-list">{institution.books.map((book) => <div className="book-row" key={book.id}><div>{book.url ? <a className="book-link" href={book.url} target="_blank" rel="noreferrer"><strong>{book.title}</strong><ExternalLink size={12} /></a> : <strong>{book.title}</strong>}<small>{book.author || '作者待补充'}{book.publisher ? ` · ${book.publisher}` : ''}</small>{book.note && <small>{book.note}</small>}</div><select value={book.status} onChange={(event) => updateBook(institution.id, book.id, { status: event.target.value as BookRecommendation['status'] })}><option>未开始</option><option>阅读中</option><option>已完成</option></select><button className="icon-btn" onClick={() => editBook(institution.id, book)} aria-label="编辑书目"><BookOpen size={14} /></button><button className="icon-btn" onClick={() => removeBook(institution.id, book.id)} aria-label="删除书目"><Trash2 size={14} /></button></div>)}</div> : <div className="empty-state compact"><BookOpen size={18} /><span>还没有添加推荐书目。</span></div>}</div></section>)}</div> : <div className="empty-state panel"><Star size={24} /><span>添加第一个目标院校，开始整理择校信息。</span></div>}</div>
}
