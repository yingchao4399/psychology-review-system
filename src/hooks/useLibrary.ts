import { createElement, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { agentActionDraftDb, agentCaptureJobDb, agentMessageDb, agentRunDb, agentSessionDb, archiveDb, attachmentDb, noteDb, questionSetDb, reciteItemDb, studyCardDb, learningEvidenceDb, toolExecutionDb } from '../indexedDb'
import type { AgentActionDraft, AgentCaptureJob, AgentMessage, AgentRun, AgentSession, ArchiveItem, LearningEvidence, MistakeAttachment, Note, QuestionSet, ReciteItem, StudyCard, ToolExecution } from '../types'

export interface StudyLibrarySnapshot {
  archiveItems: ArchiveItem[]
  questionSets: QuestionSet[]
  attachments: MistakeAttachment[]
  notes: Note[]
  studyCards: StudyCard[]
  reciteItems: ReciteItem[]
  agentSessions: AgentSession[]
  agentMessages: AgentMessage[]
  agentDrafts: AgentActionDraft[]
  agentRuns: AgentRun[]
  agentCaptureJobs: AgentCaptureJob[]
  learningEvidence: LearningEvidence[]
  toolExecutions: ToolExecution[]
  loading: boolean
  error: string
  refresh: () => Promise<void>
}

const StudyLibraryContext = createContext<StudyLibrarySnapshot | null>(null)

export function StudyLibraryProvider({ children }: { children: ReactNode }) {
  const [archiveItems, setArchiveItems] = useState<ArchiveItem[]>([])
  const [questionSets, setQuestionSets] = useState<QuestionSet[]>([])
  const [attachments, setAttachments] = useState<MistakeAttachment[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [studyCards, setStudyCards] = useState<StudyCard[]>([])
  const [reciteItems, setReciteItems] = useState<ReciteItem[]>([])
  const [agentSessions, setAgentSessions] = useState<AgentSession[]>([])
  const [agentMessages, setAgentMessages] = useState<AgentMessage[]>([])
  const [agentDrafts, setAgentDrafts] = useState<AgentActionDraft[]>([])
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([])
  const [agentCaptureJobs, setAgentCaptureJobs] = useState<AgentCaptureJob[]>([])
  const [learningEvidence, setLearningEvidence] = useState<LearningEvidence[]>([])
  const [toolExecutions, setToolExecutions] = useState<ToolExecution[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    try {
      const [items, sets, links, nextNotes, nextCards, nextRecite, nextSessions, nextMessages, nextDrafts, nextRuns, nextCaptureJobs, nextEvidence, nextExecutions] = await Promise.all([
        archiveDb.list(), questionSetDb.list(), attachmentDb.list(), noteDb.list(), studyCardDb.list(), reciteItemDb.list(), agentSessionDb.list(), agentMessageDb.list(), agentActionDraftDb.list(), agentRunDb.list(), agentCaptureJobDb.list(), learningEvidenceDb.list(), toolExecutionDb.list(),
      ])
      setArchiveItems(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      setQuestionSets(sets.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      setAttachments(links)
      setNotes(nextNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setStudyCards(nextCards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setReciteItems(nextRecite.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setAgentSessions(nextSessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setAgentMessages(nextMessages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
      setAgentDrafts(nextDrafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      setAgentRuns(nextRuns.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      setAgentCaptureJobs(nextCaptureJobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      setLearningEvidence(nextEvidence.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      setToolExecutions(nextExecutions.sort((a, b) => b.startedAt.localeCompare(a.startedAt)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法读取本机学习资料')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const listener = () => void refresh()
    window.addEventListener('study-data-changed', listener)
    window.addEventListener('study-library-updated', listener)
    window.addEventListener('agent-drafts-updated', listener)
    window.addEventListener('agent-runs-updated', listener)
    window.addEventListener('visibilitychange', listener)
    return () => {
      window.removeEventListener('study-data-changed', listener)
      window.removeEventListener('study-library-updated', listener)
      window.removeEventListener('agent-drafts-updated', listener)
      window.removeEventListener('agent-runs-updated', listener)
      window.removeEventListener('visibilitychange', listener)
    }
  }, [refresh])

  const value = useMemo(() => ({ archiveItems, questionSets, attachments, notes, studyCards, reciteItems, agentSessions, agentMessages, agentDrafts, agentRuns, agentCaptureJobs, learningEvidence, toolExecutions, loading, error, refresh }), [archiveItems, questionSets, attachments, notes, studyCards, reciteItems, agentSessions, agentMessages, agentDrafts, agentRuns, agentCaptureJobs, learningEvidence, toolExecutions, loading, error, refresh])
  return createElement(StudyLibraryContext.Provider, { value }, children)
}

export function useLibrary() {
  const library = useContext(StudyLibraryContext)
  if (!library) throw new Error('useLibrary must be used inside StudyLibraryProvider')
  return library
}

