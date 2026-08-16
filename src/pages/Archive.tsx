import { useEffect, useMemo, useState } from 'react'
import { Download, FileArchive, FileText, FolderOpen, Image, Search, Trash2, Upload, X } from '../lucide-react'
import { archiveDb, exportArchiveManifest } from '../indexedDb'
import { commitArchiveImport, exportArchiveZip, prepareArchiveImport, type ArchiveImportPlan } from '../archiveBackup'
import { chapters, questions } from '../content'
import { activeSubjects, subjectForChapter } from '../domain/subjects'
import { useLibrary } from '../hooks/useLibrary'
import type { StudyPageProps } from '../components/pageTypes'
import type { ArchiveItem } from '../types'

const allowed = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
])
const maxSize = 50 * 1024 * 1024

function formatSize(size: number) {
  return size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`
}

function iconFor(mime: string) {
  if (mime.startsWith('image/')) return Image
  if (mime === 'application/pdf') return FileText
  return FileArchive
}

export function Archive({ state }: StudyPageProps) {
  const library = useLibrary()
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState('全部')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [selected, setSelected] = useState<ArchiveItem | null>(null)
  const [error, setError] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [uploadFolder, setUploadFolder] = useState('未分类')
  const [uploadTags, setUploadTags] = useState('')
  const [uploadSubjectId, setUploadSubjectId] = useState('')
  const [uploadChapterId, setUploadChapterId] = useState('')
  const [uploadInstitutionId, setUploadInstitutionId] = useState('')
  const [uploadQuestionSetId, setUploadQuestionSetId] = useState('')
  const [uploadMistakeQuestionId, setUploadMistakeQuestionId] = useState('')
  const [uploading, setUploading] = useState(false)
  const [importPlan, setImportPlan] = useState<ArchiveImportPlan | null>(null)
  const [importing, setImporting] = useState(false)
  const folders = useMemo(() => ['全部', ...Array.from(new Set(library.archiveItems.map((item) => item.folder).filter(Boolean)))], [library.archiveItems])
  const subjects = activeSubjects(state)
  const visible = library.archiveItems.filter((item) => (folder === '全部' || item.folder === folder) && (subjectFilter === 'all' || (item.subjectId ?? subjectForChapter(item.chapterId)) === subjectFilter) && item.name.toLowerCase().includes(search.toLowerCase()))
  const allQuestions = useMemo(() => [...questions, ...library.questionSets.flatMap((set) => set.questions)], [library.questionSets])

  const chooseFiles = (files: FileList | null) => {
    if (!files) return
    setError('')
    const validFiles: File[] = []
    const rejected: string[] = []
    for (const file of Array.from(files)) {
      if (file.size > maxSize) {
        rejected.push(`${file.name} 超过 50MB`)
        continue
      }
      if (!allowed.has(file.type) && !/\.(pdf|png|jpe?g|webp|txt|csv|docx|xlsx)$/i.test(file.name)) {
        rejected.push(`${file.name} 类型不支持`)
        continue
      }
      validFiles.push(file)
    }
    if (rejected.length) setError(`${rejected.join('；')}，未加入待归档列表`)
    if (validFiles.length) setPendingFiles(validFiles)
  }

  const saveUploads = async () => {
    if (!pendingFiles.length) return
    setUploading(true)
    setError('')
    const createdIds: string[] = []
    try {
      const tags = uploadTags.split(/[|,，\s]+/).map((tag) => tag.trim()).filter(Boolean)
      for (const file of pendingFiles) {
        const id = `archive-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        await archiveDb.put({
          id,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          createdAt: new Date().toISOString(),
          folder: uploadFolder.trim() || '未分类',
          tags,
          subjectId: uploadSubjectId || (uploadChapterId ? subjectForChapter(uploadChapterId) : undefined),
          chapterId: uploadChapterId || undefined,
          institutionId: uploadInstitutionId || undefined,
          questionSetId: uploadQuestionSetId || undefined,
          mistakeQuestionId: uploadMistakeQuestionId || undefined,
          blob: file,
        })
        createdIds.push(id)
      }
      await library.refresh()
      setPendingFiles([])
      setUploadFolder('未分类')
      setUploadTags('')
      setUploadSubjectId('')
      setUploadChapterId('')
      setUploadInstitutionId('')
      setUploadQuestionSetId('')
      setUploadMistakeQuestionId('')
    } catch (reason) {
      await Promise.allSettled(createdIds.map((id) => archiveDb.delete(id)))
      setError(reason instanceof Error ? reason.message : '资料保存失败，没有留下半成品')
    } finally {
      setUploading(false)
    }
  }

  const exportManifest = async () => {
    setError('')
    try {
      const blob = new Blob([await exportArchiveManifest()], { type: 'application/json' })
      downloadBlob(blob, `心研计划-资料清单-${new Date().toISOString().slice(0, 10)}.json`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '资料清单导出失败')
    }
  }

  const exportZip = async () => {
    setError('')
    try {
      downloadBlob(await exportArchiveZip(), `心研计划-资料备份-${new Date().toISOString().slice(0, 10)}.zip`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '资料备份导出失败')
    }
  }

  const chooseImport = async (file?: File) => {
    if (!file) return
    setError('')
    try {
      setImportPlan(await prepareArchiveImport(file))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '资料备份解析失败')
    }
  }

  const confirmImport = async () => {
    if (!importPlan) return
    setImporting(true)
    setError('')
    try {
      await commitArchiveImport(importPlan)
      await library.refresh()
      setImportPlan(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '资料备份导入失败，当前数据未被覆盖')
    } finally {
      setImporting(false)
    }
  }

  const download = (item: ArchiveItem) => downloadBlob(item.blob, item.name)
  const remove = async (item: ArchiveItem) => {
    if (!window.confirm(`删除“${item.name}”吗？`)) return
    try {
      await archiveDb.delete(item.id)
      if (selected?.id === item.id) setSelected(null)
      await library.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除资料失败')
    }
  }
  const previewUrl = useMemo(() => selected ? URL.createObjectURL(selected.blob) : '', [selected])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  return <div className="stack gap-lg">
    <section className="section-intro">
      <div><p className="eyebrow">本机 IndexedDB 资料库</p><h2>把散落的资料，归档成可检索的系统</h2><p className="muted">文件保存在当前浏览器设备，不会写入学习状态 JSON，也不会自动上传网络。</p></div>
      <div className="intro-count"><strong>{library.archiveItems.length}</strong><span>个文件</span></div>
    </section>
    <section className="panel archive-toolbar">
      <div className="archive-search"><Search size={16} /><input placeholder="搜索文件名" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <select value={folder} onChange={(event) => setFolder(event.target.value)}>{folders.map((item) => <option key={item}>{item}</option>)}</select>
      <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">全部科目</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
      <label className="btn btn-primary upload-btn"><Upload size={16} />上传资料<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx" onChange={(event) => { chooseFiles(event.target.files); event.currentTarget.value = '' }} /></label>
      <button className="btn btn-secondary" onClick={exportManifest}><Download size={15} />导出清单</button>
      <button className="btn btn-secondary" onClick={exportZip}><Download size={15} />导出资料包</button>
      <label className="btn btn-secondary upload-btn"><Upload size={15} />导入资料包<input type="file" accept=".zip,application/zip" onChange={(event) => { void chooseImport(event.target.files?.[0]); event.currentTarget.value = '' }} /></label>
    </section>
    {(error || library.error) && <div className="form-error"><X size={15} />{error || library.error}</div>}
    {library.loading && <div className="empty-state compact panel">正在读取本机资料库…</div>}
    {pendingFiles.length > 0 && <UploadDialog state={state} library={library} allQuestions={allQuestions} files={pendingFiles} folder={uploadFolder} tags={uploadTags} subjectId={uploadSubjectId} chapterId={uploadChapterId} institutionId={uploadInstitutionId} questionSetId={uploadQuestionSetId} mistakeQuestionId={uploadMistakeQuestionId} uploading={uploading} onClose={() => setPendingFiles([])} onSave={saveUploads} setFolder={setUploadFolder} setTags={setUploadTags} setSubjectId={setUploadSubjectId} setChapterId={setUploadChapterId} setInstitutionId={setUploadInstitutionId} setQuestionSetId={setUploadQuestionSetId} setMistakeQuestionId={setUploadMistakeQuestionId} />}
    {importPlan && <ImportDialog plan={importPlan} importing={importing} onClose={() => setImportPlan(null)} onConfirm={confirmImport} />}
    <div className="archive-layout">
      <section className="panel archive-list">
        {visible.length ? visible.map((item) => {
          const Icon = iconFor(item.mimeType)
          return <div role="button" tabIndex={0} className={`archive-row ${selected?.id === item.id ? 'selected' : ''}`} key={item.id} onClick={() => setSelected(item)} onKeyDown={(event) => event.key === 'Enter' && setSelected(item)}>
            <span className="archive-icon"><Icon size={18} /></span>
            <span className="archive-main"><strong>{item.name}</strong><small>{item.folder} · {formatSize(item.size)}{item.tags.length ? ` · ${item.tags.join('、')}` : ''}</small></span>
            <button className="icon-btn" onClick={(event) => { event.stopPropagation(); download(item) }} aria-label="下载"><Download size={15} /></button>
            <button className="icon-btn" onClick={(event) => { event.stopPropagation(); void remove(item) }} aria-label="删除"><Trash2 size={15} /></button>
          </div>
        }) : <div className="empty-state"><FolderOpen size={24} /><span>还没有符合条件的资料。</span></div>}
      </section>
      <section className="panel archive-preview">
        {selected ? <><div className="panel-heading"><div><p className="eyebrow">资料预览</p><h3>{selected.name}</h3><span className="muted">{formatSize(selected.size)} · {selected.folder}{selected.tags.length ? ` · ${selected.tags.join('、')}` : ''}</span></div><button className="icon-btn" onClick={() => setSelected(null)} aria-label="关闭预览"><X size={17} /></button></div>{selected.mimeType.startsWith('image/') && <img className="archive-image-preview" src={previewUrl} alt={selected.name} />}{selected.mimeType === 'application/pdf' && <iframe className="archive-pdf-preview" src={previewUrl} title={selected.name} />}{selected.mimeType === 'text/plain' || selected.mimeType === 'text/csv' ? <TextPreview blob={selected.blob} /> : null}{!selected.mimeType.startsWith('image/') && selected.mimeType !== 'application/pdf' && selected.mimeType !== 'text/plain' && selected.mimeType !== 'text/csv' && <div className="empty-state"><FileArchive size={25} /><span>此格式保留原文件，请下载后查看。</span></div>}<button className="btn btn-secondary btn-block" onClick={() => download(selected)}><Download size={15} />下载原文件</button></> : <div className="empty-state"><FolderOpen size={28} /><span>选择左侧文件查看预览。</span></div>}
      </section>
    </div>
  </div>
}

function UploadDialog({ state, library, allQuestions, files, folder, tags, subjectId, chapterId, institutionId, questionSetId, mistakeQuestionId, uploading, onClose, onSave, setFolder, setTags, setSubjectId, setChapterId, setInstitutionId, setQuestionSetId, setMistakeQuestionId }: {
  state: StudyPageProps['state']
  library: ReturnType<typeof useLibrary>
  allQuestions: typeof questions
  files: File[]
  folder: string
  tags: string
  subjectId: string
  chapterId: string
  institutionId: string
  questionSetId: string
  mistakeQuestionId: string
  uploading: boolean
  onClose: () => void
  onSave: () => void
  setFolder: (value: string) => void
  setTags: (value: string) => void
  setSubjectId: (value: string) => void
  setChapterId: (value: string) => void
  setInstitutionId: (value: string) => void
  setQuestionSetId: (value: string) => void
  setMistakeQuestionId: (value: string) => void
}) {
  const subjects = activeSubjects(state)
  const moduleOptions = chapters.filter((chapter) => !subjectId || (chapter.subjectId ?? subjectForChapter(chapter.id)) === subjectId)
  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <section className="settings-dialog archive-upload-dialog">
      <div className="dialog-head"><div><p className="eyebrow">本地归档</p><h2>确认保存资料</h2></div><button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button></div>
      <p className="muted">文件只会写入当前浏览器的 IndexedDB，不会自动上传。</p>
      <div className="archive-file-list">{files.map((file) => <div key={`${file.name}-${file.size}`}><FileArchive size={15} /><span>{file.name}</span><small>{formatSize(file.size)}</small></div>)}</div>
      <div className="settings-form archive-upload-form">
        <label><span>文件夹</span><input value={folder} onChange={(event) => setFolder(event.target.value)} placeholder="例如：专业课资料" /></label>
        <label><span>标签</span><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="用空格或逗号分隔，例如：普通心理学 背诵" /></label>
        <div className="form-grid">
          <label><span>关联科目</span><select value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setChapterId('') }}><option value="">不关联</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          <label><span>关联模块</span><select value={chapterId} onChange={(event) => { setChapterId(event.target.value); if (event.target.value) setSubjectId(subjectForChapter(event.target.value)) }}><option value="">不关联</option>{moduleOptions.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select></label>
          <label><span>关联院校</span><select value={institutionId} onChange={(event) => setInstitutionId(event.target.value)}><option value="">不关联</option>{state.institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}</select></label>
          <label><span>关联题库</span><select value={questionSetId} onChange={(event) => setQuestionSetId(event.target.value)}><option value="">不关联</option>{library.questionSets.map((set) => <option key={set.id} value={set.id}>{set.name}</option>)}</select></label>
          <label><span>关联错题</span><select value={mistakeQuestionId} onChange={(event) => setMistakeQuestionId(event.target.value)}><option value="">不关联</option>{state.mistakes.map((mistake) => { const question = allQuestions.find((item) => item.id === mistake.questionId); return question ? <option key={mistake.questionId} value={mistake.questionId}>{question.stem.slice(0, 28)}</option> : null })}</select></label>
        </div>
      </div>
      <div className="question-actions"><button className="btn btn-secondary" onClick={onClose}>取消</button><button className="btn btn-primary" disabled={uploading} onClick={onSave}><Upload size={15} />{uploading ? '保存中…' : '保存到归档'}</button></div>
    </section>
  </div>
}

function ImportDialog({ plan, importing, onClose, onConfirm }: { plan: ArchiveImportPlan; importing: boolean; onClose: () => void; onConfirm: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true"><section className="settings-dialog archive-upload-dialog"><div className="dialog-head"><div><p className="eyebrow">资料恢复</p><h2>确认导入资料包</h2></div><button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button></div><p className="muted">导入前会跳过内容重复的文件，不会覆盖已有资料。</p><div className="archive-import-summary"><span>新增文件：{plan.archiveItems.length}</span><span>新增题库：{plan.questionSets.length}</span><span>新增附件：{plan.attachments.length}</span><span>跳过文件：{plan.skippedFileCount}</span><span>跳过题库：{plan.skippedQuestionSetCount}</span></div>{plan.warnings.length > 0 && <div className="import-errors">{plan.warnings.slice(0, 6).map((warning) => <div key={warning}>{warning}</div>)}</div>}<div className="question-actions"><button className="btn btn-secondary" onClick={onClose}>取消</button><button className="btn btn-primary" disabled={importing} onClick={onConfirm}>{importing ? '导入中…' : '确认导入'}</button></div></section></div>
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
}

function TextPreview({ blob }: { blob: Blob }) {
  const [text, setText] = useState('正在读取…')
  useEffect(() => { void blob.text().then(setText) }, [blob])
  return <pre className="text-preview">{text}</pre>
}
