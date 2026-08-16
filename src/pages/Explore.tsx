import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Brain, Check, ChevronRight, CircleHelp, FileArchive, FileText, Plus, Search, Star, Target } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { addActivity, completeMatchingTask } from '../domain/actions'
import { createAgentActionDraft, createAgentRunForDraft } from '../domain/agent'
import { buildMindscape, branchCard, cardFromArchive, cardToNote, createEdge, createSession, createStudyCard, EXPLORATION_QUESTION_SET_ID, exploreActivity, fallbackDraft, filterCards, generatedQuestionFromCard, normalizeStudyCard, relationLabels, reviewStudyCard } from '../domain/explore'
import { examCodeLabel } from '../domain/exam'
import { defaultRecitePack, reciteItemFromCard, reciteItemFromSelection, createSelectionDraft, DEFAULT_RECITE_PACK_ID } from '../domain/recite'
import { activeSubjects, subjectForChapter, subjectName } from '../domain/subjects'
import { buildTermEntries, createSelectionSource, explainTerm } from '../domain/terms'
import { atomicMultiPut, explorationEdgeDb, explorationNodeDb, explorationSessionDb, noteDb, questionSetDb, reciteItemDb, recitePackDb, selectionDraftDb, studyCardDb, textSelectionDb } from '../indexedDb'
import { useLibrary } from '../hooks/useLibrary'
import { AnnotatedText } from '../components/AnnotatedText'
import { AgentPanel } from '../components/AgentPanel'
import type { AiExplorationDraft, ExamCode, ExplorationEdge, ExplorationNode, ExplorationRelation, ExplorationSession, GeneratedPracticeItem, Note, SelectionActionType, StudyCard, StudyCardReviewGrade, StudyCardSourceType, TermEntry, TextSelectionSource } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

type SourceChoice = StudyCardSourceType

async function jsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(path, { ...init, signal: init?.signal ?? controller.signal })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || '\u8bf7\u6c42\u5931\u8d25\uff1a' + response.status)
    return data as T
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new Error('Agent request timed out')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
}

function sourceLabel(source: SourceChoice) {
  return ({ prompt: 'Prompt', knowledge: 'Knowledge', mistake: 'Mistake', archive: 'Archive', note: 'Note', institution: 'Institution', ai: 'AI branch' } as const)[source]
}

function cardIcon(source: StudyCardSourceType) {
  if (source === 'archive') return <FileArchive size={16} />
  if (source === 'note') return <FileText size={16} />
  if (source === 'mistake') return <CircleHelp size={16} />
  if (source === 'knowledge') return <BookOpen size={16} />
  return <Brain size={16} />
}

function cardEvidence(card: StudyCard) {
  const normalized = normalizeStudyCard(card)
  return [{ id: 'card-' + card.id, kind: 'studyCard' as const, title: card.title, detail: (normalized.back || card.content).slice(0, 160), sourceId: card.id, subjectId: card.subjectId, chapterId: card.chapterId, href: '/explore', status: 'verified' as const }]
}

export function Explore({ state, update, today }: StudyPageProps) {
  const [params, setParams] = useSearchParams()
  const requestedChapter = params.get('chapter') || ''
  const requestedSubject = params.get('subject') || 'all'
  const library = useLibrary()
  const [cards, setCards] = useState<StudyCard[]>([])
  const [sessions, setSessions] = useState<ExplorationSession[]>([])
  const [nodes, setNodes] = useState<ExplorationNode[]>([])
  const [edges, setEdges] = useState<ExplorationEdge[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [source, setSource] = useState<SourceChoice>('prompt')
  const [sourceId, setSourceId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [subjectId, setSubjectId] = useState(requestedSubject)
  const [chapterId, setChapterId] = useState(requestedChapter)
  const [examCode, setExamCode] = useState<ExamCode>(state.settings?.examCode ?? '312')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [activeTerm, setActiveTerm] = useState<TermEntry | null>(null)
  const [selection, setSelection] = useState<TextSelectionSource | null>(null)

  const allQuestions = useMemo(() => [...questions, ...library.questionSets.flatMap((set) => set.questions)], [library.questionSets])
  const subjects = activeSubjects(state)
  const termEntries = useMemo(() => buildTermEntries(knowledgePoints), [])
  const visibleCards = useMemo(() => filterCards(cards, search, chapterId, examCode).filter((card) => subjectId === 'all' || (card.subjectId ?? subjectForChapter(card.chapterId)) === subjectId), [cards, search, chapterId, examCode, subjectId])
  const selected = cards.find((card) => card.id === selectedId) ?? visibleCards[0] ?? cards[0]
  const selectedCard = selected ? normalizeStudyCard(selected) : undefined
  const selectedRevealed = selectedCard ? Boolean(revealed[selectedCard.id]) : false
  const mindscape = useMemo(() => buildMindscape(chapters, knowledgePoints, allQuestions, cards, state.mistakes, state), [allQuestions, cards, state])
  const chapterOptions = chapters.filter((chapter) => subjectId === 'all' || subjectForChapter(chapter.id) === subjectId)
  const sourceQuestions = allQuestions.filter((question) => (!chapterId || question.chapterId === chapterId) && (subjectId === 'all' || (question.subjectId ?? subjectForChapter(question.chapterId)) === subjectId))
  const resolvedSubjectId = subjectId !== 'all' ? subjectId : subjectForChapter(chapterId)

  const refresh = async () => {
    const [nextCards, nextSessions, nextNodes, nextEdges, nextNotes] = await Promise.all([studyCardDb.list(), explorationSessionDb.list(), explorationNodeDb.list(), explorationEdgeDb.list(), noteDb.list()])
    const sortedCards = nextCards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    setCards(sortedCards)
    setSessions(nextSessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    setNodes(nextNodes)
    setEdges(nextEdges)
    setNotes(nextNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    if (!selectedId && sortedCards[0]) setSelectedId(sortedCards[0].id)
  }

  useEffect(() => { void refresh() }, [])
  useEffect(() => { if (library.studyCards.length) setCards(library.studyCards) }, [library.studyCards])
  useEffect(() => { if (requestedChapter) { setChapterId(requestedChapter); setSubjectId(subjectForChapter(requestedChapter)) } }, [requestedChapter])

  const enqueueDraft = async (draft: ReturnType<typeof createAgentActionDraft>, input: string, contextSummary: string) => {
    const run = createAgentRunForDraft(draft, input, contextSummary)
    await atomicMultiPut([{ store: 'agentActionDrafts', value: draft as unknown as Record<string, unknown> }, { store: 'agentRuns', value: run as unknown as Record<string, unknown> }])
    window.dispatchEvent(new CustomEvent('agent-drafts-updated'))
    window.dispatchEvent(new CustomEvent('agent-runs-updated'))
    window.dispatchEvent(new CustomEvent('study-library-updated'))
    setStatus('\u5df2\u8fdb\u5165 Agent \u5f85\u786e\u8ba4\u6536\u4ef6\u7bb1\uff0c\u786e\u8ba4\u540e\u624d\u4f1a\u5199\u5165\u5b66\u4e60\u5e93\u3002')
  }

  const sourceContext = () => {
    if (source === 'knowledge') {
      const point = knowledgePoints.find((item) => item.id === sourceId) ?? knowledgePoints.find((item) => item.chapterId === chapterId)
      return point ? { title: point.title, content: point.summary, sourceId: point.id, chapterId: point.chapterId, subjectId: point.subjectId ?? subjectForChapter(point.chapterId), knowledgePointIds: [point.id], tags: [point.importance, '知识点探索'] } : null
    }
    if (source === 'mistake') {
      const question = sourceQuestions.find((item) => item.id === sourceId) ?? sourceQuestions[0]
      return question ? { title: `错题复盘：${question.stem.slice(0, 24)}`, content: `${question.stem}\n解析：${question.explanation}`, sourceId: question.id, chapterId: question.chapterId, subjectId: question.subjectId ?? subjectForChapter(question.chapterId), knowledgePointIds: [question.knowledgePointId], tags: ['错题探索', ...question.tags] } : null
    }
    if (source === 'archive') {
      const item = library.archiveItems.find((entry) => entry.id === sourceId) ?? library.archiveItems[0]
      return item ? { ...cardFromArchive(item, examCode, chapterId), subjectId: item.subjectId ?? resolvedSubjectId } : null
    }
    if (source === 'note') {
      const note = notes.find((item) => item.id === sourceId) ?? notes[0]
      return note ? { title: `笔记探索：${note.title}`, content: note.blocks.map((block) => block.content).join('\n').slice(0, 1600), sourceId: note.id, chapterId: note.chapterId, subjectId: note.subjectId ?? subjectForChapter(note.chapterId), knowledgePointIds: note.knowledgePointIds, tags: ['笔记探索', ...note.tags] } : null
    }
    if (source === 'institution') {
      const institution = state.institutions.find((item) => item.id === sourceId) ?? state.institutions.find((item) => item.isPrimary) ?? state.institutions[0]
      return institution ? { title: `院校书目探索：${institution.name}`, content: institution.books.map((book) => `${book.title} ${book.author || ''} ${book.status}`).join('\n') || institution.note || '请围绕目标院校书目建立复习路径。', sourceId: institution.id, chapterId, subjectId: resolvedSubjectId, knowledgePointIds: [], tags: ['院校书目', institution.programType, institution.examCode] } : null
    }
    return null
  }

  const startExplore = async (useAi = false) => {
    setError('')
    setStatus('')
    const context = sourceContext()
    const chapterTitle = chapters.find((chapter) => chapter.id === (context?.chapterId || chapterId))?.title
    const seedPrompt = context?.content || prompt
    if (!seedPrompt.trim()) { setError('\u8bf7\u8f93\u5165\u95ee\u9898\uff0c\u6216\u9009\u62e9\u4e00\u4e2a\u53ef\u63d0\u70bc\u7684\u6765\u6e90\u3002'); return }
    let aiDraft: AiExplorationDraft = fallbackDraft({ prompt: seedPrompt, title: context?.title || prompt, chapterTitle })
    if (useAi) {
      setAiBusy(true)
      try {
        aiDraft = await jsonRequest<AiExplorationDraft>('/api/explore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: context?.title || prompt, context: seedPrompt }) })
      } catch (reason) {
        setError(reason instanceof Error ? reason.message + '\uff1b\u5df2\u6539\u7528\u672c\u5730\u89c4\u5219\u751f\u6210\u5f85\u786e\u8ba4\u5361\u7247\u3002' : '\u6a21\u578b\u6682\u4e0d\u53ef\u7528\uff0c\u5df2\u6539\u7528\u672c\u5730\u89c4\u5219\u3002')
      } finally {
        setAiBusy(false)
      }
    }
    const cardSubject = context?.subjectId || resolvedSubjectId
    const cardChapter = context?.chapterId || chapterId || undefined
    const draft = createAgentActionDraft({
      sessionId: 'explore-card-actions', intent: 'explore', tool: 'createStudyCard', title: aiDraft.title,
      description: '\u751f\u6210\u4e00\u5f20\u53ef\u7ffb\u9762\u3001\u53ef\u590d\u4e60\u7684\u5b66\u4e60\u5361\u7247\u3002',
      payload: { title: aiDraft.title, content: aiDraft.content, front: '\u8bf7\u56de\u5fc6\uff1a' + aiDraft.title, back: aiDraft.content, hint: aiDraft.keyPoints?.slice(0, 2).join(' / '), keywords: aiDraft.keyPoints ?? [], mnemonic: aiDraft.mnemonic, examTrap: aiDraft.reviewAdvice, sourceType: source, sourceId: context?.sourceId, subjectId: cardSubject, chapterId: cardChapter, knowledgePointId: context?.knowledgePointIds?.[0], tags: context?.tags || ['\u81ea\u7531\u95ee\u9898'], contextSummary: context?.title || prompt },
      evidence: context ? [{ id: 'source-' + (context.sourceId || 'prompt'), kind: source === 'knowledge' ? 'knowledgePoint' : source === 'note' ? 'note' : source === 'archive' ? 'archive' : source === 'mistake' ? 'mistake' : 'system', title: context.title, detail: context.content.slice(0, 160), sourceId: context.sourceId, subjectId: cardSubject, chapterId: cardChapter, href: '/explore', status: context.sourceId ? 'verified' : 'needs-verification' }] : [],
      role: 'ExploreAgent',
    })
    await enqueueDraft(draft, seedPrompt, '\u63a2\u7d22\u8d77\u70b9\u751f\u6210\u80cc\u8bf5\u5361\u7247')
  }

  const branch = async (relation: ExplorationEdge['relation']) => {
    if (!selectedCard) return
    setError('')
    let aiDraft: AiExplorationDraft = fallbackDraft({ prompt: (relationLabels[relation as keyof typeof relationLabels] || relation) + '\n' + (selectedCard.back || selectedCard.content), title: selectedCard.title + ' ? ' + (relationLabels[relation as keyof typeof relationLabels] || relation) })
    try {
      aiDraft = await jsonRequest<AiExplorationDraft>('/api/explore/generate-card', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: relationLabels[relation as keyof typeof relationLabels] || relation, context: (selectedCard.front || selectedCard.title) + '\n' + (selectedCard.back || selectedCard.content) }) })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message + '\uff1b\u5df2\u751f\u6210\u672c\u5730\u5206\u652f\u8349\u7a3f\u3002' : '\u6a21\u578b\u6682\u4e0d\u53ef\u7528\uff0c\u5df2\u751f\u6210\u672c\u5730\u5206\u652f\u8349\u7a3f\u3002')
    }
    const draft = createAgentActionDraft({
      sessionId: 'explore-card-actions', intent: 'explore', tool: 'createStudyCard', title: aiDraft.title,
      description: '\u4ece\u5f53\u524d\u5361\u7247\u751f\u6210\u5206\u652f\u5361\u7247\uff0c\u786e\u8ba4\u540e\u5199\u5165\u5b66\u4e60\u5e93\u3002',
      payload: { title: aiDraft.title, content: aiDraft.content, front: '\u8bf7\u56de\u5fc6\uff1a' + aiDraft.title, back: aiDraft.content, hint: aiDraft.keyPoints?.slice(0, 2).join(' / '), keywords: aiDraft.keyPoints ?? [], mnemonic: aiDraft.mnemonic, examTrap: aiDraft.reviewAdvice, sourceType: 'ai', sourceId: selectedCard.id, upstreamCardId: selectedCard.id, relation, subjectId: selectedCard.subjectId, chapterId: selectedCard.chapterId, knowledgePointId: selectedCard.knowledgePointIds[0], tags: Array.from(new Set([...(selectedCard.tags ?? []), relationLabels[relation as keyof typeof relationLabels] || relation])), contextSummary: selectedCard.title },
      evidence: cardEvidence(selectedCard),
      role: 'ExploreAgent',
    })
    await enqueueDraft(draft, selectedCard.title, '\u4ece\u5b66\u4e60\u5361\u7247\u751f\u6210\u5206\u652f')
  }

  const saveToNote = async () => {
    if (!selectedCard) return
    const content = ['# ' + (selectedCard.front || selectedCard.title), selectedCard.back || selectedCard.content, selectedCard.hint ? '\n\u63d0\u793a\uff1a' + selectedCard.hint : '', selectedCard.examTrap ? '\n\u8003\u6cd5/\u9677\u9631\uff1a' + selectedCard.examTrap : ''].filter(Boolean).join('\n\n')
    const draft = createAgentActionDraft({
      sessionId: 'explore-card-actions', intent: 'note', tool: 'createNote', title: '\u5361\u7247\u7b14\u8bb0\uff1a' + selectedCard.title,
      description: '\u628a\u8fd9\u5f20\u5361\u7247\u8f6c\u4e3a\u53ef\u7f16\u8f91\u7b14\u8bb0\u3002',
      payload: { title: selectedCard.title, content, sourceCardId: selectedCard.id, subjectId: selectedCard.subjectId, chapterId: selectedCard.chapterId, knowledgePointId: selectedCard.knowledgePointIds[0] },
      evidence: cardEvidence(selectedCard), role: 'NoteAgent',
    })
    await enqueueDraft(draft, selectedCard.title, '\u5b66\u4e60\u5361\u7247\u8f6c\u7b14\u8bb0')
  }

  const generateQuestion = async () => {
    if (!selectedCard) return
    setError('')
    const payload: Record<string, unknown> = { sourceCardId: selectedCard.id, generatedFromCardId: selectedCard.id, title: selectedCard.title, subjectId: selectedCard.subjectId, chapterId: selectedCard.chapterId, knowledgePointId: selectedCard.knowledgePointIds[0] }
    try {
      const data = await jsonRequest<{ questions?: GeneratedPracticeItem[] }>('/api/explore/generate-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ context: (selectedCard.front || selectedCard.title) + '\n' + (selectedCard.back || selectedCard.content) }) })
      const item = Array.isArray(data.questions) ? data.questions[0] : undefined
      if (item?.stem) Object.assign(payload, { questionStem: item.stem, options: item.options, answer: item.answer, explanation: item.explanation, difficulty: item.difficulty, frequency: item.frequency })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message + '\uff1b\u9898\u76ee\u8349\u7a3f\u5df2\u6539\u7528\u672c\u5730\u964d\u7ea7\u3002' : '\u6a21\u578b\u6682\u4e0d\u53ef\u7528\uff0c\u9898\u76ee\u8349\u7a3f\u5df2\u6539\u7528\u672c\u5730\u964d\u7ea7\u3002')
    }
    const draft = createAgentActionDraft({
      sessionId: 'explore-card-actions', intent: 'explore', tool: 'createQuestion', title: '\u751f\u6210\u7ec3\u4e60\uff1a' + selectedCard.title,
      description: '\u6839\u636e\u5b66\u4e60\u5361\u7247\u751f\u6210\u9898\u76ee\uff0c\u786e\u8ba4\u540e\u5199\u5165\u9898\u5e93\u3002',
      payload, evidence: cardEvidence(selectedCard), role: 'ExploreAgent',
    })
    await enqueueDraft(draft, selectedCard.title, '\u4ece\u5b66\u4e60\u5361\u7247\u751f\u6210\u7ec3\u4e60\u9898')
  }

  const ensureRecitePack = async () => {
    const packs = await recitePackDb.list()
    const existing = packs.find((pack) => pack.id === DEFAULT_RECITE_PACK_ID)
    if (existing) return existing
    const pack = defaultRecitePack(examCode)
    await recitePackDb.put(pack)
    return pack
  }

  const addCardToRecite = async () => {
    if (!selectedCard) return
    const draft = createAgentActionDraft({
      sessionId: 'explore-card-actions', intent: 'recite', tool: 'createReciteItem', title: '\u80cc\u8bf5\uff1a' + (selectedCard.front || selectedCard.title),
      description: '\u628a\u8fd9\u5f20\u5b66\u4e60\u5361\u7247\u538b\u7f29\u8fdb\u80cc\u8bf5\u5305\uff0c\u786e\u8ba4\u540e\u5199\u5165\u3002',
      payload: { sourceCardId: selectedCard.id, title: selectedCard.front || selectedCard.title, content: selectedCard.back || selectedCard.content, subjectId: selectedCard.subjectId, chapterId: selectedCard.chapterId },
      evidence: cardEvidence(selectedCard),
      role: 'ReciteAgent',
    })
    await enqueueDraft(draft, selectedCard.title, '\u4ece\u5b66\u4e60\u5361\u7247\u751f\u6210\u80cc\u8bf5\u9879')
  }

  const addTermToRecite = async (term: TermEntry) => {
    const draft = createAgentActionDraft({
      sessionId: 'explore-term-actions', intent: 'recite', tool: 'createReciteItem', title: '\u672f\u8bed\u80cc\u8bf5\uff1a' + term.term,
      description: '\u628a\u672f\u8bed\u89e3\u91ca\u8f6c\u6210\u80cc\u8bf5\u9879\uff0c\u786e\u8ba4\u540e\u5199\u5165\u3002',
      payload: { title: term.term, content: term.summary, sourceType: 'term', sourceId: term.id, subjectId: subjectForChapter(term.chapterId), chapterId: term.chapterId, tags: [term.importance, '\u672f\u8bed'] },
      evidence: [{ id: 'term-' + term.id, kind: 'knowledgePoint', title: term.term, detail: term.summary, sourceId: term.knowledgePointId, subjectId: subjectForChapter(term.chapterId), chapterId: term.chapterId, href: '/explore', status: 'verified' }],
      role: 'ReciteAgent',
    })
    await enqueueDraft(draft, term.term, '\u672f\u8bed\u8f6c\u80cc\u8bf5\u9879')
  }

  const captureSelection = () => {
    if (!selected) return
    const text = window.getSelection()?.toString().trim() ?? ''
    if (text.length < 2) return
    const source = createSelectionSource({ sourceType: 'explore-card', sourceId: selected.id, text, examCode: selected.examCode, customExamCode: selected.customExamCode, chapterId: selected.chapterId, subjectId: selected.subjectId })
    setSelection(source)
  }

  const handleSelectionAction = async (action: SelectionActionType) => {
    if (!selection) return
    await textSelectionDb.put(selection)
    await selectionDraftDb.put(createSelectionDraft(selection, action))
    const basePayload = { selectionSourceId: selection.id, rawText: selection.text, content: selection.text, title: selection.text.slice(0, 24), subjectId: selection.subjectId, chapterId: selection.chapterId }
    const tool = action === 'recite' ? 'createReciteItem' : action === 'note' ? 'createNote' : action === 'question' ? 'createQuestion' : 'createStudyCard'
    const intent = action === 'recite' ? 'recite' : action === 'note' ? 'note' : 'explore'
    const payload = tool === 'createStudyCard' ? { ...basePayload, front: '\u8bf7\u89e3\u91ca\u8fd9\u6bb5\uff1a' + selection.text.slice(0, 60), back: selection.text, sourceType: 'prompt', contextSummary: '\u6765\u81ea\u9009\u4e2d\u6587\u672c' } : basePayload
    const draft = createAgentActionDraft({
      sessionId: 'explore-selection-actions', intent, tool, title: '\u9009\u4e2d\u6587\u672c\uff1a' + selection.text.slice(0, 18),
      description: '\u9009\u4e2d\u6587\u672c\u5df2\u8f6c\u6210\u53ef\u786e\u8ba4\u7684 Agent \u8349\u7a3f\u3002',
      payload, role: tool === 'createNote' ? 'NoteAgent' : tool === 'createReciteItem' ? 'ReciteAgent' : 'ExploreAgent',
    })
    await enqueueDraft(draft, selection.text, '\u9009\u4e2d\u6587\u672c\u64cd\u4f5c')
    setSelection(null)
  }


  const exploreTerm = async (term: TermEntry) => {
    const draft = createAgentActionDraft({
      sessionId: 'explore-term-actions', intent: 'explore', tool: 'createStudyCard', title: '\u672f\u8bed\u5361\u7247\uff1a' + term.term,
      description: '\u628a\u672f\u8bed\u89e3\u91ca\u8f6c\u6210\u53ef\u80cc\u8bf5\u7684\u5361\u7247\u3002',
      payload: { title: term.term, content: term.summary, front: '\u8bf7\u89e3\u91ca\uff1a' + term.term, back: term.summary, keywords: [term.term], sourceType: 'knowledge', sourceId: term.knowledgePointId, subjectId: subjectForChapter(term.chapterId), chapterId: term.chapterId, knowledgePointId: term.knowledgePointId, tags: [term.importance, '\u672f\u8bed'], contextSummary: '\u6765\u81ea\u672f\u8bed\u6807\u6ce8' },
      evidence: [{ id: 'term-' + term.id, kind: 'knowledgePoint', title: term.term, detail: term.summary, sourceId: term.knowledgePointId, subjectId: subjectForChapter(term.chapterId), chapterId: term.chapterId, href: '/explore', status: 'verified' }],
      role: 'ExploreAgent',
    })
    await enqueueDraft(draft, term.term, '\u672f\u8bed\u751f\u6210\u5b66\u4e60\u5361\u7247')
    setActiveTerm(null)
  }


  const addToPlan = () => {
    if (!selectedCard) return
    update((current) => {
      const plan = current.plans[today] ?? { date: today, generatedAt: new Date().toISOString(), budgetMinutes: current.settings?.dailyMinutes ?? 10, tasks: [] }
      const id = `${today}:explore:${selectedCard.id}`
      if (plan.tasks.some((task) => task.id === id)) return current
      return { ...current, plans: { ...current.plans, [today]: { ...plan, tasks: [...plan.tasks, { id, date: today, type: 'explore', title: '\u590d\u4e60\u5361\u7247\uff1a' + selectedCard.title, minutes: 10, targetId: selectedCard.id, chapterId: selectedCard.chapterId, subjectId: selectedCard.subjectId, completed: false, slot: 'evening' }] } } }
    })
    setStatus('已加入今日计划。')
  }

  const reviewCard = async (grade: StudyCardReviewGrade) => {
    if (!selectedCard) return
    const next = reviewStudyCard(selectedCard, grade, today)
    await studyCardDb.put(next)
    setCards((current) => current.map((item) => item.id === next.id ? next : item))
    window.dispatchEvent(new CustomEvent('study-library-updated'))
    setStatus(grade === 'good' ? '\u5df2\u8bb0\u5f55\uff1a\u4f1a\u4e86\u3002' : grade === 'hard' ? '\u5df2\u8bb0\u5f55\uff1a\u6a21\u7cca\uff0c\u7a0d\u540e\u590d\u4e60\u3002' : '\u5df2\u8bb0\u5f55\uff1a\u4e0d\u4f1a\uff0c\u660e\u5929\u518d\u590d\u4e60\u3002')
  }


  return <div className="stack gap-lg explore-page">
    <section className="section-intro">
      <div>
        <p className="eyebrow">Agent ? Study sticky notes</p>
        <h2>Recite card library</h2>
        <p className="muted">Cards are for recall and scheduled review. Questions, notes, recite items and branches now go to the Agent inbox before they write to the study library.</p>
      </div>
      <div className="intro-count"><strong>{cards.length}</strong><span>cards</span></div>
    </section>

    {error && <div className="form-error">{error}</div>}
    {status && <div className="api-feedback success"><Check size={14} />{status}</div>}

    <section className="panel explore-starter">
      <div className="panel-heading"><div><p className="eyebrow">Create draft</p><h3>Turn a source into a review card</h3></div><span className="tag tag-teal">{examCodeLabel(examCode)}</span></div>
      <div className="explore-form-grid">
        <label><span>Source</span><select value={source} onChange={(event) => { setSource(event.target.value as SourceChoice); setSourceId('') }}>{(['prompt', 'knowledge', 'mistake', 'archive', 'note', 'institution'] as SourceChoice[]).map((item) => <option value={item} key={item}>{sourceLabel(item)}</option>)}</select></label>
        <label><span>Exam</span><select value={examCode} onChange={(event) => setExamCode(event.target.value as ExamCode)}><option value="312">312</option><option value="347">347</option><option value="custom">Custom</option></select></label>
        <label><span>Subject</span><select value={subjectId} onChange={(event) => { const next = event.target.value; setSubjectId(next); if (chapterId && next !== 'all' && subjectForChapter(chapterId) !== next) setChapterId(''); setParams(next === 'all' ? {} : { subject: next }) }}><option value="all">All subjects</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
        <label><span>Module</span><select value={chapterId} onChange={(event) => { const next = event.target.value; setChapterId(next); if (next) setSubjectId(subjectForChapter(next)); setParams(next ? { chapter: next, subject: subjectForChapter(next) } : subjectId === 'all' ? {} : { subject: subjectId }) }}><option value="">Any module</option>{chapterOptions.map((chapter) => <option value={chapter.id} key={chapter.id}>{chapter.title}</option>)}</select></label>
        {source === 'knowledge' && <label><span>Knowledge point</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Auto</option>{knowledgePoints.filter((point) => !chapterId || point.chapterId === chapterId).map((point) => <option value={point.id} key={point.id}>{point.title}</option>)}</select></label>}
        {source === 'mistake' && <label><span>Question</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Auto</option>{sourceQuestions.map((question) => <option value={question.id} key={question.id}>{question.stem.slice(0, 36)}</option>)}</select></label>}
        {source === 'archive' && <label><span>Archive</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Auto</option>{library.archiveItems.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
        {source === 'note' && <label><span>Note</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Auto</option>{notes.map((note) => <option value={note.id} key={note.id}>{note.title}</option>)}</select></label>}
        {source === 'institution' && <label><span>Institution</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Auto</option>{state.institutions.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
      </div>
      <textarea className="explore-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Example: What is the difference between working memory and short-term memory?" />
      <div className="question-actions"><button className="btn btn-secondary" onClick={() => void startExplore(false)}><Plus size={15} />Create card draft</button><button className="btn btn-primary" disabled={aiBusy} onClick={() => void startExplore(true)}><Brain size={15} />{aiBusy ? 'Connecting Agent' : 'AI card draft'}</button></div>
    </section>

    <div className="explore-layout">
      <section className="panel explore-card-list">
        <div className="archive-search"><Search size={15} /><input placeholder="Search cards" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <div className="explore-card-stack">{visibleCards.map((card) => { const normalized = normalizeStudyCard(card); return <button key={card.id} className={'explore-card-row ' + (selected?.id === card.id ? 'selected' : '')} onClick={() => setSelectedId(card.id)}><span className="mistake-icon">{cardIcon(card.sourceType)}</span><span><strong>{normalized.front || card.title}</strong><small>{subjectName(subjects, card.subjectId ?? subjectForChapter(card.chapterId))} ? {sourceLabel(card.sourceType)} ? next {normalized.nextReviewDate || '-'}</small></span><ChevronRight size={15} /></button> })}{!visibleCards.length && <div className="empty-state compact"><Brain size={20} /><span>No review cards yet.</span></div>}</div>
      </section>

      <section className="panel explore-card-detail">
        {selectedCard ? <>
          <div className="panel-heading"><div><p className="eyebrow">{sourceLabel(selectedCard.sourceType)} ? {examCodeLabel(selectedCard.examCode, selectedCard.customExamCode)}</p><h3>{selectedCard.title}</h3>{selectedCard.contextSummary && <small className="muted">{selectedCard.contextSummary}</small>}</div><span className={'tag ' + (selectedCard.status === 'weak' ? 'tag-coral' : selectedCard.status === 'mastered' ? 'tag-teal' : 'tag-soft')}>{selectedCard.status}</span></div>
          <button className={'study-flash-card ' + (selectedRevealed ? 'revealed' : '')} onClick={() => setRevealed((current) => ({ ...current, [selectedCard.id]: !current[selectedCard.id] }))}>
            <p className="eyebrow">{selectedRevealed ? 'Back answer' : 'Front prompt'}</p>
            {selectedRevealed ? <div className="explore-card-content" onMouseUp={captureSelection}><AnnotatedText text={selectedCard.back || selectedCard.content} entries={termEntries} onTerm={setActiveTerm} /></div> : <div className="explore-card-content"><h3>{selectedCard.front || selectedCard.title}</h3><p className="muted">{selectedCard.hint || 'Click to flip and check the answer.'}</p></div>}
          </button>
          <div className="flash-card-meta">{selectedCard.keywords?.slice(0, 6).map((item) => <span className="tag tag-soft" key={item}>{item}</span>)}{selectedCard.mnemonic && <span className="tag tag-teal">Mnemonic: {selectedCard.mnemonic}</span>}{selectedCard.examTrap && <span className="tag tag-coral">Trap: {selectedCard.examTrap}</span>}</div>
          {selection && <div className="selection-menu"><strong>Selected: {selection.text.slice(0, 30)}</strong><button onClick={() => void handleSelectionAction('explain')}>Explain</button><button onClick={() => void handleSelectionAction('question')}>Question</button><button onClick={() => void handleSelectionAction('note')}>Note</button><button onClick={() => void handleSelectionAction('recite')}>Recite</button><button onClick={() => void handleSelectionAction('confusing')}>Confusing point</button><button onClick={() => void handleSelectionAction('explore')}>Branch</button><button onClick={() => setSelection(null)}>Cancel</button></div>}
          <div className="study-card-review-actions"><button className="btn btn-secondary" onClick={() => void reviewCard('again')}><Star size={14} />Again</button><button className="btn btn-secondary" onClick={() => void reviewCard('hard')}><Star size={14} />Hard</button><button className="btn btn-primary" onClick={() => void reviewCard('good')}><Star size={14} />Good</button></div>
          <div className="explore-action-grid">{(['drilldown', 'diverge', 'compare', 'summarize', 'practice'] as ExplorationRelation[]).map((relation) => <button className="btn btn-secondary" key={relation} onClick={() => void branch(relation)}>{String(relation)}</button>)}<button className="btn btn-secondary" onClick={() => void saveToNote()}><FileText size={14} />To note</button><button className="btn btn-secondary" onClick={() => void generateQuestion()}><CircleHelp size={14} />{'\u751f\u6210\u4f8b\u9898'}</button><button className="btn btn-secondary" onClick={() => void addCardToRecite()}><BookOpen size={14} />Recite</button><button className="btn btn-secondary" onClick={addToPlan}><Target size={14} />Plan</button></div>
          {selectedCard.generatedQuestionIds?.length ? <Link className="text-link" to={'/practice?question=' + selectedCard.generatedQuestionIds[0]}>Open generated question <ChevronRight size={14} /></Link> : null}
        </> : <div className="empty-state"><Brain size={24} /><span>Select or create a card.</span></div>}
      </section>
    </div>

    {activeTerm && <div className="term-popover panel"><div className="panel-heading"><div><p className="eyebrow">Term</p><h3>{activeTerm.term}</h3></div><button className="icon-btn" onClick={() => setActiveTerm(null)} aria-label="Close">x</button></div>{(() => { const detail = explainTerm(activeTerm, allQuestions, state.mistakes); return <><p className="muted">{detail.summary}</p><div className="term-meta"><span>{chapters.find((chapter) => chapter.id === detail.chapterId)?.title}</span><span>{detail.importance}</span><span>{detail.relatedQuestionCount} related questions</span><span>{detail.wrongCount} weak mistakes</span></div><p>{detail.advice}</p><div className="explore-action-grid"><button className="btn btn-primary" onClick={() => void exploreTerm(activeTerm)}>Card draft</button><button className="btn btn-secondary" onClick={() => void addTermToRecite(activeTerm)}>Recite draft</button></div></> })()}</div>}

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">MindScape</p><h3>Module map</h3></div></div>
      <div className="mindscape-grid">{mindscape.filter((node) => subjectId === 'all' || subjectForChapter(node.chapter.id) === subjectId).map((node) => <button key={node.chapter.id} className="mindscape-node" onClick={() => { setChapterId(node.chapter.id); setSubjectId(subjectForChapter(node.chapter.id)); setParams({ chapter: node.chapter.id, subject: subjectForChapter(node.chapter.id) }) }}><strong>{node.chapter.index}. {node.chapter.title}</strong><span>{node.progress}% ? {node.meta.cardCount} cards</span></button>)}</div>
    </section>

    <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">Path</p><h3>Recent branches</h3></div></div>
      {sessions.length ? <div className="explore-path-list">{sessions.slice(0, 5).map((session) => <div key={session.id}><strong>{session.title}</strong><small>{nodes.filter((node) => node.sessionId === session.id).length} nodes ? {edges.filter((edge) => edge.sessionId === session.id).length} edges</small></div>)}</div> : <div className="empty-state compact"><Brain size={20} /><span>Confirmed card drafts will appear here.</span></div>}
    </section>
  </div>
}
