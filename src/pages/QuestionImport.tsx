import { useState } from 'react'
import { Check, FilePlus2, Trash2, Upload, X } from '../lucide-react'
import { archiveDb, questionSetDb } from '../indexedDb'
import { useLibrary } from '../hooks/useLibrary'
import { chapters, questions as builtInQuestions } from '../content'
import { makeQuestionSet, previewQuestionImport, type ImportPreview } from '../questionImport'
import { MANUAL_MISTAKE_SET_ID } from '../manualMistakes'
import { activeSubjects, PENDING_SUBJECT_ID, subjectForChapter, subjectName } from '../domain/subjects'
import type { StudyPageProps } from '../components/pageTypes'

export function QuestionImport({ state }: StudyPageProps) {
  const library = useLibrary()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [setName, setSetName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const existing = [...builtInQuestions, ...library.questionSets.flatMap((set) => set.questions)]
  const subjects = activeSubjects(state)
  const pendingPreviewCount = preview?.questions.filter((question) => (question.subjectId ?? subjectForChapter(question.chapterId)) === PENDING_SUBJECT_ID).length ?? 0

  const selectFile = async (candidate?: File) => {
    if (!candidate) return
    setBusy(true); setError(''); setFile(candidate); setPreview(null)
    try { setPreview(await previewQuestionImport(candidate, existing)); setSetName(candidate.name.replace(/\.[^.]+$/, '')) } catch (reason) { setError(reason instanceof Error ? reason.message : '文件解析失败'); await archiveDb.put({ id: `archive-${Date.now()}`, name: candidate.name, mimeType: candidate.type || 'application/octet-stream', size: candidate.size, createdAt: new Date().toISOString(), folder: '题库导入失败', tags: ['解析失败'], blob: candidate }); await library.refresh() } finally { setBusy(false) }
  }
  const confirmImport = async () => { if (!preview || !setName.trim()) return; await questionSetDb.put(makeQuestionSet(setName.trim(), preview)); setPreview(null); setFile(null); setSetName(''); await library.refresh() }
  const remove = async (id: string) => { if (id === MANUAL_MISTAKE_SET_ID) { setError('手工错题是系统练习集，不能在题库导入页删除'); return } if (!window.confirm('删除这个练习集吗？')) return; await questionSetDb.delete(id); await library.refresh() }

  return <div className="stack gap-lg"><section className="section-intro"><div><p className="eyebrow">JSON · CSV · XLSX</p><h2>把已有题库变成可练习的集合</h2><p className="muted">先预览字段、错误行和重复题，再确认写入；无法识别科目的题目会进入待归类中心。</p></div><div className="intro-count"><strong>{library.questionSets.length}</strong><span>个练习集</span></div></section><section className="panel import-drop"><div className="import-drop-icon"><Upload size={22} /></div><div><h3>上传题库文件</h3><p className="muted">必填：题干、选项、正确答案。支持 subject/科目、chapter/章节、knowledgePoint/知识点字段。</p></div><label className="btn btn-primary upload-btn">选择文件<input type="file" accept=".json,.csv,.xlsx" onChange={(event) => selectFile(event.target.files?.[0])} /></label></section>{busy && <div className="empty-state compact panel">正在解析文件…</div>}{error && <div className="form-error"><X size={15} />{error}</div>}{preview && <section className="panel import-preview"><div className="panel-heading"><div><p className="eyebrow">导入预览</p><h3>{preview.sourceName}</h3></div><span className="tag tag-teal">{preview.questions.length} 道可导入</span></div><div className="import-summary"><span>错误行：{preview.errors.length}</span><span>重复题：{preview.duplicateCount}</span><span>待归类：{pendingPreviewCount}</span><span>已有题库：{existing.length}</span></div>{preview.errors.length > 0 && <div className="import-errors">{preview.errors.slice(0, 5).map((item) => <div key={item.row}>第 {item.row} 行：{item.message}</div>)}</div>}<label className="import-name"><span>练习集名称</span><input value={setName} onChange={(event) => setSetName(event.target.value)} /></label><div className="import-question-preview">{preview.questions.slice(0, 5).map((question) => <div key={question.id}><strong>{question.stem}</strong><small>{subjectName(subjects, question.subjectId ?? subjectForChapter(question.chapterId))} · {chapters.find((chapter) => chapter.id === question.chapterId)?.title} · {question.options.length} 个选项</small></div>)}</div><div className="question-actions"><button className="btn btn-secondary" onClick={() => { setPreview(null); setFile(null) }}>取消</button><button className="btn btn-primary" disabled={!preview.questions.length || !setName.trim()} onClick={confirmImport}><Check size={15} />确认导入</button></div></section>}{library.questionSets.length ? <section className="panel"><div className="panel-heading"><div><p className="eyebrow">已导入</p><h3>我的练习集</h3></div></div><div className="question-set-list">{library.questionSets.map((set) => <div className="question-set-row" key={set.id}><FilePlus2 size={18} /><div><strong>{set.name}</strong><small>{set.sourceFileName} · {set.questions.length} 道题</small></div>{set.id === MANUAL_MISTAKE_SET_ID ? <span className="tag tag-soft">系统</span> : <button className="icon-btn" onClick={() => remove(set.id)} aria-label="删除练习集"><Trash2 size={15} /></button>}</div>)}</div></section> : <div className="empty-state panel"><FilePlus2 size={24} /><span>导入后，练习集会出现在这里。</span></div>}</div>
}
