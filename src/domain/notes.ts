import type { ActivityRecord, AiJob, Note, NoteAiDraft, NoteFilter } from '../types'

export const defaultNoteFilter: NoteFilter = {
  search: '',
  examCode: 'all',
  subjectId: '',
  chapterId: '',
  tag: '',
  institutionId: '',
  aiDraft: 'all',
}

export function filterNotes(notes: Note[], filter: Partial<NoteFilter>): Note[] {
  const next = { ...defaultNoteFilter, ...filter }
  const needle = next.search.trim().toLowerCase()
  return notes.filter((note) => {
    const haystack = `${note.title} ${note.tags.join(' ')} ${note.blocks.map((block) => block.content).join(' ')}`.toLowerCase()
    return (!needle || haystack.includes(needle))
      && (next.examCode === 'all' || note.examCode === next.examCode)
      && (!next.subjectId || note.subjectId === next.subjectId)
      && (!next.chapterId || note.chapterId === next.chapterId)
      && (!next.tag || note.tags.includes(next.tag))
      && (!next.institutionId || note.institutionId === next.institutionId)
      && (next.aiDraft === 'all' || (next.aiDraft === 'with-draft' ? Boolean(note.aiDraft) : !note.aiDraft))
  })
}

export function noteToMarkdown(note: Note): string {
  const exam = note.examCode === 'custom' ? note.customExamCode || '自定义' : note.examCode
  const lines = [`# ${note.title}`, '', `- 考试体系：${exam}`]
  if (note.tags.length) lines.push(`- 标签：${note.tags.join('、')}`)
  if (note.outline?.items.length) lines.push('', `## ${note.outline.title}`, ...note.outline.items.map((item) => `- ${item}`))
  lines.push('')
  for (const block of note.blocks) {
    if (block.type === 'heading') lines.push(`${'#'.repeat(block.level ?? 2)} ${block.content}`, '')
    if (block.type === 'paragraph') lines.push(block.content, '')
    if (block.type === 'list') lines.push(...block.content.split('\n').filter(Boolean).map((item) => `- ${item.replace(/^[-*]\s*/, '')}`), '')
    if (block.type === 'quote') lines.push(`> ${block.content}`, '')
    if (block.type === 'image') lines.push(`![${block.content}](attachment:${block.assetId || block.content})`, '')
    if (block.type === 'archive') lines.push(`[资料：${block.content}](archive:${block.archiveItemId || ''})`, '')
  }
  if (note.aiDraft?.reviewAdvice) lines.push('## 复习建议', '', note.aiDraft.reviewAdvice)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

export function applyAiDraft(note: Note, draft: NoteAiDraft = note.aiDraft!): Note {
  if (!draft) return note
  return {
    ...note,
    aiDraft: undefined,
    outline: draft.outline,
    mindMap: draft.mindMap,
    blocks: [
      ...note.blocks,
      { id: `block-ai-${Date.now()}`, type: 'heading', content: 'AI 整合笔记', level: 2 },
      { id: `block-ai-note-${Date.now()}`, type: 'paragraph', content: draft.integratedNote || draft.recognizedText },
    ],
    updatedAt: new Date().toISOString(),
  }
}

export function discardAiDraft(note: Note): Note {
  const { aiDraft: _discarded, ...rest } = note
  return { ...rest, updatedAt: new Date().toISOString() }
}

export function keepAiDraft(note: Note, draft: NoteAiDraft): Note {
  return { ...note, aiDraft: draft, outline: draft.outline, mindMap: draft.mindMap, updatedAt: new Date().toISOString() }
}

export function createAiJob(noteId: string, type: AiJob['type'], assetId?: string): AiJob {
  const now = new Date().toISOString()
  return { id: `ai-job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, noteId, assetId, type, status: 'queued', retryCount: 0, createdAt: now, updatedAt: now }
}

export function retryAiJob(job: AiJob): AiJob {
  return { ...job, status: 'queued', retryCount: job.retryCount + 1, error: undefined, updatedAt: new Date().toISOString() }
}

export function markNoteReviewed(note: Note, date: string): { note: Note; activity: Omit<ActivityRecord, 'id' | 'timestamp'> } {
  return {
    note: { ...note, reviewStatus: 'reviewed', lastReviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    activity: { date, type: 'note', minutes: 10, subjectId: note.subjectId, chapterId: note.chapterId, noteId: note.id },
  }
}