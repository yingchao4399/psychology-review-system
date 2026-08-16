import { useEffect, useMemo, useState } from 'react'
import { Check, Download, Image, Plus, Trash2, Upload } from '../lucide-react'
import { BlobImage } from '../components/BlobImage'
import type { StudyPageProps } from '../components/pageTypes'
import { addActivity } from '../domain/actions'
import { filterNotes, markNoteReviewed, noteToMarkdown } from '../domain/notes'
import { activeSubjects } from '../domain/subjects'
import { noteAssetDb, noteDb } from '../indexedDb'
import type { Note, NoteAsset } from '../types'

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createNote(examCode: Note['examCode'], subjectId?: string): Note {
  const now = new Date().toISOString()
  return {
    id: uid('note'),
    title: '未命名复习笔记',
    examCode,
    subjectId,
    knowledgePointIds: [],
    tags: [],
    blocks: [
      { id: uid('block'), type: 'heading', content: '核心概念', level: 1 },
      { id: uid('block'), type: 'paragraph', content: '' },
    ],
    sourceLinks: [],
    syncStatus: 'local',
    reviewStatus: 'new',
    createdAt: now,
    updatedAt: now,
  }
}

function noteBody(note: Note) {
  return note.blocks.filter((block) => block.type === 'paragraph' || block.type === 'list' || block.type === 'quote').map((block) => block.content).join('\n\n')
}

function updateBody(note: Note, content: string): Note {
  const blocks = note.blocks.filter((block) => block.type !== 'paragraph')
  return { ...note, blocks: [...blocks, { id: uid('block'), type: 'paragraph', content }], updatedAt: new Date().toISOString() }
}

export function Notes({ state, update, today }: StudyPageProps) {
  const subjects = activeSubjects(state)
  const [notes, setNotes] = useState<Note[]>([])
  const [assets, setAssets] = useState<NoteAsset[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [search, setSearch] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [draftTitle, setDraftTitle] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    const [nextNotes, nextAssets] = await Promise.all([noteDb.list(), noteAssetDb.list()])
    const sorted = nextNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    setNotes(sorted)
    setAssets(nextAssets)
    setSelectedId((current) => current || sorted[0]?.id || '')
  }

  useEffect(() => { void refresh().catch(() => setMessage('无法读取笔记数据')) }, [])

  const visibleNotes = useMemo(() => filterNotes(notes, { search, subjectId }), [notes, search, subjectId])
  const selected = notes.find((note) => note.id === selectedId) ?? visibleNotes[0] ?? notes[0]
  const selectedAssets = selected ? assets.filter((asset) => asset.noteId === selected.id) : []

  useEffect(() => {
    if (!selected) return
    setDraftTitle(selected.title)
    setDraftBody(noteBody(selected))
  }, [selected?.id])

  const createNew = async () => {
    const note = createNote(state.settings?.examCode ?? '312', subjectId || subjects[0]?.id)
    await noteDb.put(note)
    await refresh()
    setSelectedId(note.id)
    setMessage('已新建笔记')
  }

  const save = async () => {
    if (!selected) return
    setBusy(true)
    try {
      const next = updateBody({ ...selected, title: draftTitle.trim() || '未命名复习笔记' }, draftBody)
      await noteDb.put(next)
      await refresh()
      setSelectedId(next.id)
      setMessage('笔记已保存')
    } finally {
      setBusy(false)
    }
  }

  const uploadAssets = async (files: FileList | null) => {
    if (!selected || !files?.length) return
    setBusy(true)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue
        const asset: NoteAsset = { id: uid('note-asset'), noteId: selected.id, name: file.name, mimeType: file.type, size: file.size, blob: file, createdAt: new Date().toISOString() }
        await noteAssetDb.put(asset)
      }
      await refresh()
      setMessage('图片已保存')
    } finally {
      setBusy(false)
    }
  }

  const deleteAsset = async (assetId: string) => {
    await noteAssetDb.delete(assetId)
    await refresh()
    setMessage('图片已删除')
  }

  const exportMarkdown = () => {
    if (!selected) return
    const blob = new Blob([noteToMarkdown(updateBody({ ...selected, title: draftTitle || selected.title }, draftBody))], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${selected.title || 'note'}.md`
    link.click()
    URL.revokeObjectURL(url)
  }

  const markReviewed = async () => {
    if (!selected) return
    const result = markNoteReviewed(selected, today)
    await noteDb.put(result.note)
    update((current) => addActivity(current, result.activity))
    await refresh()
    setMessage('已记录本次笔记复习')
  }

  return <div className="page notes-page">
    <section className="section-head compact-agent-bar">
      <div>
        <p className="eyebrow">学习库</p>
        <h1>笔记中心</h1>
        <p>保存文字笔记、课程截图和 Explore 自动归档内容。</p>
      </div>
      <button className="btn btn-primary" onClick={() => void createNew()}><Plus size={16} />新建笔记</button>
    </section>

    <section className="notes-shell">
      <aside className="notes-list-panel">
        <input className="field" placeholder="搜索笔记" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="field" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
          <option value="">全部科目</option>
          <option value="pending-classification">待归类</option>
          {subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}
        </select>
        <div className="notes-list">
          {visibleNotes.length ? visibleNotes.map((note) => <button className={`note-list-item ${selected?.id === note.id ? 'active' : ''}`} key={note.id} onClick={() => setSelectedId(note.id)}>
            <strong>{note.title}</strong>
            <span>{note.updatedAt.slice(0, 10)} · {note.reviewStatus === 'reviewed' ? '已复习' : '待复习'}</span>
          </button>) : <div className="empty-state compact"><Image size={18} /><span>还没有匹配的笔记</span></div>}
        </div>
      </aside>

      <main className="note-editor-panel">
        {selected ? <>
          <div className="note-editor-toolbar">
            <input className="field note-title-input" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} />
            <button className="btn btn-primary" disabled={busy} onClick={() => void save()}><Check size={15} />保存</button>
            <button className="btn btn-secondary" onClick={exportMarkdown}><Download size={15} />导出</button>
            <button className="btn btn-secondary" onClick={() => void markReviewed()}><Check size={15} />已复习</button>
          </div>
          <textarea className="note-body-editor" value={draftBody} onChange={(event) => setDraftBody(event.target.value)} placeholder="输入标题、正文、课程要点或复盘记录" />
          <div className="note-assets-head">
            <strong>课程截图 / 图片笔记</strong>
            <label className="btn btn-secondary"><Upload size={15} />上传图片<input type="file" accept="image/*" multiple hidden onChange={(event) => void uploadAssets(event.target.files)} /></label>
          </div>
          <div className="note-assets-grid">
            {selectedAssets.map((asset) => <article className="note-asset-card" key={asset.id}>
              <BlobImage blob={asset.blob} alt={asset.name} />
              <div><span>{asset.name}</span><button className="icon-btn" onClick={() => void deleteAsset(asset.id)} aria-label="删除图片"><Trash2 size={14} /></button></div>
            </article>)}
          </div>
        </> : <div className="empty-state"><FileTextIcon /><span>先新建一篇笔记</span></div>}
      </main>
    </section>

    {message && <div className="api-feedback success"><Check size={14} />{message}</div>}
  </div>
}

function FileTextIcon() {
  return <Image size={20} />
}