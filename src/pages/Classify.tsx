import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Brain, Check, FileArchive, FilePlus2, FileText, Search, X } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { collectPendingClassifications, applyClassificationPatch, patchQuestion } from '../domain/classification'
import { activeSubjects, PENDING_SUBJECT_ID, subjectForChapter } from '../domain/subjects'
import { archiveDb, noteDb, questionSetDb, reciteItemDb, studyCardDb } from '../indexedDb'
import { useLibrary } from '../hooks/useLibrary'
import type { ClassifiableItem, ClassifiableItemType, ClassificationPatch, Note, ReciteItem, StudyCard } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

const typeLabels: Record<ClassifiableItemType | 'all', string> = {
  all: '全部',
  question: '题目',
  archive: '资料',
  note: '笔记',
  mistake: '错题',
  studyCard: '探索卡片',
  reciteItem: '背诵项',
}

const typeIcons: Record<ClassifiableItemType, ReactNode> = {
  question: <FilePlus2 size={16} />,
  archive: <FileArchive size={16} />,
  note: <FileText size={16} />,
  mistake: <X size={16} />,
  studyCard: <Brain size={16} />,
  reciteItem: <Check size={16} />,
}

export function Classify({ state }: StudyPageProps) {
  const library = useLibrary()
  const [notes, setNotes] = useState<Note[]>([])
  const [cards, setCards] = useState<StudyCard[]>([])
  const [reciteItems, setReciteItems] = useState<ReciteItem[]>([])
  const [typeFilter, setTypeFilter] = useState<ClassifiableItemType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [subjectId, setSubjectId] = useState(PENDING_SUBJECT_ID)
  const [chapterId, setChapterId] = useState('')
  const [knowledgePointId, setKnowledgePointId] = useState('')
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const refreshExtra = async () => {
    const [nextNotes, nextCards, nextReciteItems] = await Promise.all([noteDb.list(), studyCardDb.list(), reciteItemDb.list()])
    setNotes(nextNotes)
    setCards(nextCards)
    setReciteItems(nextReciteItems)
  }

  useEffect(() => { void refreshExtra().catch(() => undefined) }, [])

  const subjects = activeSubjects(state).filter((subject) => subject.id !== PENDING_SUBJECT_ID)
  const modules = chapters.filter((chapter) => (chapter.subjectId ?? subjectForChapter(chapter.id)) === subjectId)
  const points = knowledgePoints.filter((point) => !chapterId || point.chapterId === chapterId)
  const pending = useMemo(() => collectPendingClassifications(state, { archiveItems: library.archiveItems, questionSets: library.questionSets, notes, studyCards: cards, reciteItems, questions }), [state, library.archiveItems, library.questionSets, notes, cards, reciteItems])
  const visible = pending.filter((item) => (typeFilter === 'all' || item.type === typeFilter) && (!search.trim() || `${item.title} ${item.detail ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())))
  const selected = visible.filter((item) => selectedIds.includes(item.id))
  const selectableIds = visible.map((item) => item.id)
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id))

  const toggle = (id: string) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  const toggleAll = () => setSelectedIds((current) => allSelected ? current.filter((id) => !selectableIds.includes(id)) : Array.from(new Set([...current, ...selectableIds])))

  const applyOne = async (item: ClassifiableItem, patch: ClassificationPatch) => {
    const sourceId = item.sourceId
    if (!sourceId) throw new Error(`${item.title} 缺少来源 ID`)
    if (item.type === 'archive') {
      const original = library.archiveItems.find((entry) => entry.id === sourceId)
      if (!original) throw new Error(`找不到资料：${item.title}`)
      await archiveDb.put(applyClassificationPatch(original, patch))
      return
    }
    if (item.type === 'note') {
      const original = notes.find((entry) => entry.id === sourceId)
      if (!original) throw new Error(`找不到笔记：${item.title}`)
      await noteDb.put(applyClassificationPatch(original, patch))
      return
    }
    if (item.type === 'studyCard') {
      const original = cards.find((entry) => entry.id === sourceId)
      if (!original) throw new Error(`找不到探索卡片：${item.title}`)
      await studyCardDb.put(applyClassificationPatch(original, patch))
      return
    }
    if (item.type === 'reciteItem') {
      const original = reciteItems.find((entry) => entry.id === sourceId)
      if (!original) throw new Error(`找不到背诵项：${item.title}`)
      await reciteItemDb.put(applyClassificationPatch(original, patch))
      return
    }
    const set = library.questionSets.find((entry) => entry.id === item.questionSetId || entry.questions.some((question) => question.id === sourceId))
    if (!set) throw new Error(`找不到可写入题集：${item.title}`)
    await questionSetDb.put({ ...set, questions: set.questions.map((question) => question.id === sourceId ? patchQuestion(question, patch) : question) })
  }

  const applySelected = async () => {
    setStatus('')
    setErrors([])
    if (!selected.length) { setErrors(['请先选择需要归类的内容']); return }
    if (!subjectId || subjectId === PENDING_SUBJECT_ID) { setErrors(['请选择目标科目']); return }
    setSaving(true)
    const patch: ClassificationPatch = { subjectId, chapterId: chapterId || undefined, knowledgePointId: knowledgePointId || undefined }
    const failures: string[] = []
    for (const item of selected) {
      try { await applyOne(item, patch) } catch (reason) { failures.push(reason instanceof Error ? reason.message : `${item.title} 归类失败`) }
    }
    await Promise.all([library.refresh(), refreshExtra()])
    setSelectedIds([])
    setSaving(false)
    setErrors(failures)
    setStatus(failures.length ? `已完成 ${selected.length - failures.length} 项，${failures.length} 项失败。` : `已归类 ${selected.length} 项。`)
  }

  return <div className="stack gap-lg">
    <section className="section-intro">
      <div><p className="eyebrow">待归类中心</p><h2>把散落的题目、资料和笔记放回科目体系里</h2><p className="muted">这里集中处理没有科目归属的内容。归类后，它们才能稳定进入计划、统计、背诵和探索闭环。</p></div>
      <div className="intro-count"><strong>{pending.length}</strong><span>项待归类</span></div>
    </section>

    {status && <div className="api-feedback success"><Check size={14} />{status}</div>}
    {errors.length > 0 && <div className="form-error"><X size={15} /><span>{errors.slice(0, 3).join('；')}</span></div>}

    <section className="panel classify-toolbar">
      <div className="archive-search"><Search size={15} /><input value={search} placeholder="搜索待归类内容" onChange={(event) => setSearch(event.target.value)} /></div>
      <div className="tabs">{(['all', 'question', 'archive', 'note', 'mistake', 'studyCard', 'reciteItem'] as const).map((type) => <button key={type} className={typeFilter === type ? 'active' : ''} onClick={() => setTypeFilter(type)}>{typeLabels[type]}</button>)}</div>
    </section>

    <section className="panel classify-bulk">
      <div className="panel-heading"><div><p className="eyebrow">批量归类</p><h3>{selected.length ? `已选择 ${selected.length} 项` : '选择内容后指定科目'}</h3></div><button className="btn btn-secondary" onClick={toggleAll}>{allSelected ? '取消全选' : '全选当前列表'}</button></div>
      <div className="form-grid">
        <label><span>目标科目</span><select value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setChapterId(''); setKnowledgePointId('') }}><option value={PENDING_SUBJECT_ID}>请选择科目</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label><span>模块 / 章节</span><select value={chapterId} onChange={(event) => { setChapterId(event.target.value); setKnowledgePointId('') }}><option value="">暂不指定</option>{modules.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select></label>
        <label><span>知识点</span><select value={knowledgePointId} onChange={(event) => setKnowledgePointId(event.target.value)}><option value="">暂不指定</option>{points.map((point) => <option key={point.id} value={point.id}>{point.title}</option>)}</select></label>
      </div>
      <div className="question-actions"><button className="btn btn-primary" disabled={saving || !selected.length} onClick={() => void applySelected()}><Check size={15} />{saving ? '归类中…' : '应用归类'}</button></div>
    </section>

    {visible.length ? <section className="panel classify-list">
      {visible.map((item) => <label className={`classify-row ${selectedIds.includes(item.id) ? 'selected' : ''}`} key={item.id}>
        <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggle(item.id)} />
        <span className="mistake-icon">{typeIcons[item.type]}</span>
        <span><strong>{item.title}</strong><small>{typeLabels[item.type]} · {item.detail || '待补充信息'}</small></span>
        <b>{item.subjectId || '未归类'}</b>
      </label>)}
    </section> : <div className="empty-state panel"><Check size={24} /><span>当前没有待归类内容。导入无法识别科目的资料或题目后，会出现在这里。</span></div>}
  </div>
}
