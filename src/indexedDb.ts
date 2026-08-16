import type { AgentActionDraft, AgentCaptureJob, AgentMessage, AgentRun, AgentSession, AgentToolRun, AiJob, ArchiveItem, ExplorationEdge, ExplorationNode, ExplorationSession, LearningAssetLink, LearningEvidence, MistakeAttachment, ModelTaskAssignment, Note, NoteAsset, NoteSyncLink, QuestionSet, ReciteItem, RecitePack, SelectionActionDraft, StudyCard, SyncConflictDraft, TermAnnotation, TextSelectionSource, ToolExecution } from './types'

const DB_NAME = 'psychology-review-library'
const DB_VERSION = 10

type StoreName = 'agentSessions' | 'agentMessages' | 'agentActionDrafts' | 'agentToolRuns' | 'agentRuns' | 'agentCaptureJobs' | 'archiveItems' | 'questionSets' | 'mistakeAttachments' | 'notes' | 'noteAssets' | 'noteSyncLinks' | 'noteAiJobs' | 'syncConflictDrafts' | 'studyCards' | 'explorationSessions' | 'explorationNodes' | 'explorationEdges' | 'termAnnotations' | 'textSelectionSources' | 'selectionActionDrafts' | 'recitePacks' | 'reciteItems' | 'modelTaskAssignments' | 'learningEvidence' | 'learningAssetLinks' | 'toolExecutions'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
            if (!db.objectStoreNames.contains('agentSessions')) {
        const store = db.createObjectStore('agentSessions', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
      }
      if (!db.objectStoreNames.contains('agentMessages')) {
        const store = db.createObjectStore('agentMessages', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains('agentActionDrafts')) {
        const store = db.createObjectStore('agentActionDrafts', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('status', 'status')
      }
      if (!db.objectStoreNames.contains('agentToolRuns')) {
        const store = db.createObjectStore('agentToolRuns', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
      }
      if (!db.objectStoreNames.contains('agentRuns')) {
        const store = db.createObjectStore('agentRuns', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains('agentCaptureJobs')) {
        const store = db.createObjectStore('agentCaptureJobs', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('status', 'status')
        store.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains('archiveItems')) {
        const store = db.createObjectStore('archiveItems', { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
        store.createIndex('mistakeQuestionId', 'mistakeQuestionId')
      }
      if (!db.objectStoreNames.contains('questionSets')) db.createObjectStore('questionSets', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('mistakeAttachments')) {
        const store = db.createObjectStore('mistakeAttachments', { keyPath: 'id' })
        store.createIndex('mistakeQuestionId', 'mistakeQuestionId')
      }
      if (!db.objectStoreNames.contains('notes')) {
        const store = db.createObjectStore('notes', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
        store.createIndex('chapterId', 'chapterId')
        store.createIndex('institutionId', 'institutionId')
        store.createIndex('mistakeQuestionId', 'mistakeQuestionId')
      }
      if (!db.objectStoreNames.contains('noteAssets')) {
        const store = db.createObjectStore('noteAssets', { keyPath: 'id' })
        store.createIndex('noteId', 'noteId')
      }
      if (!db.objectStoreNames.contains('noteSyncLinks')) {
        const store = db.createObjectStore('noteSyncLinks', { keyPath: 'id' })
        store.createIndex('noteId', 'noteId')
        store.createIndex('provider', 'provider')
      }
      if (!db.objectStoreNames.contains('noteAiJobs')) {
        const store = db.createObjectStore('noteAiJobs', { keyPath: 'id' })
        store.createIndex('noteId', 'noteId')
        store.createIndex('status', 'status')
      }
      if (!db.objectStoreNames.contains('syncConflictDrafts')) {
        const store = db.createObjectStore('syncConflictDrafts', { keyPath: 'id' })
        store.createIndex('noteId', 'noteId')
      }
      if (!db.objectStoreNames.contains('studyCards')) {
        const store = db.createObjectStore('studyCards', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
        store.createIndex('chapterId', 'chapterId')
        store.createIndex('sourceType', 'sourceType')
      }
      if (!db.objectStoreNames.contains('explorationSessions')) {
        const store = db.createObjectStore('explorationSessions', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
        store.createIndex('chapterId', 'chapterId')
      }
      if (!db.objectStoreNames.contains('explorationNodes')) {
        const store = db.createObjectStore('explorationNodes', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('cardId', 'cardId')
      }
      if (!db.objectStoreNames.contains('explorationEdges')) {
        const store = db.createObjectStore('explorationEdges', { keyPath: 'id' })
        store.createIndex('sessionId', 'sessionId')
        store.createIndex('fromNodeId', 'fromNodeId')
      }
      if (!db.objectStoreNames.contains('termAnnotations')) {
        const store = db.createObjectStore('termAnnotations', { keyPath: 'id' })
        store.createIndex('termId', 'termId')
        store.createIndex('sourceId', 'sourceId')
      }
      if (!db.objectStoreNames.contains('textSelectionSources')) {
        const store = db.createObjectStore('textSelectionSources', { keyPath: 'id' })
        store.createIndex('sourceId', 'sourceId')
        store.createIndex('sourceType', 'sourceType')
      }
      if (!db.objectStoreNames.contains('selectionActionDrafts')) {
        const store = db.createObjectStore('selectionActionDrafts', { keyPath: 'id' })
        store.createIndex('selectionSourceId', 'selectionSourceId')
        store.createIndex('status', 'status')
      }
      if (!db.objectStoreNames.contains('recitePacks')) {
        const store = db.createObjectStore('recitePacks', { keyPath: 'id' })
        store.createIndex('updatedAt', 'updatedAt')
      }
      if (!db.objectStoreNames.contains('reciteItems')) {
        const store = db.createObjectStore('reciteItems', { keyPath: 'id' })
        store.createIndex('packId', 'packId')
        store.createIndex('sourceId', 'sourceId')
        store.createIndex('status', 'status')
      }
      if (!db.objectStoreNames.contains('modelTaskAssignments')) db.createObjectStore('modelTaskAssignments', { keyPath: 'task' })
      if (!db.objectStoreNames.contains('learningEvidence')) {
        const store = db.createObjectStore('learningEvidence', { keyPath: 'id' })
        store.createIndex('sourceAssetId', 'sourceAssetId')
        store.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains('learningAssetLinks')) {
        const store = db.createObjectStore('learningAssetLinks', { keyPath: 'id' })
        store.createIndex('sourceId', 'sourceId')
        store.createIndex('targetId', 'targetId')
      }
      if (!db.objectStoreNames.contains('toolExecutions')) {
        const store = db.createObjectStore('toolExecutions', { keyPath: 'id' })
        store.createIndex('draftId', 'draftId')
        store.createIndex('startedAt', 'startedAt')
      }
      const transaction = request.transaction
      const ensureIndex = (storeName: StoreName, indexName: string) => {
        if (!transaction || !db.objectStoreNames.contains(storeName)) return
        const store = transaction.objectStore(storeName)
        if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName)
      }
      ensureIndex('archiveItems', 'subjectId')
      ensureIndex('notes', 'subjectId')
      ensureIndex('studyCards', 'subjectId')
      ensureIndex('reciteItems', 'subjectId')
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onblocked = () => reject(new Error('IndexedDB upgrade is blocked by another open tab'))
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'))
  })
}

export function notifyStudyLibraryChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('study-data-changed'))
    window.dispatchEvent(new CustomEvent('study-library-updated'))
  }
}

async function withStore<T>(storeName: StoreName, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction
    try {
      transaction = db.transaction(storeName, mode)
    } catch (reason) {
      db.close()
      reject(reason)
      return
    }
    const request = operation(transaction.objectStore(storeName))
    let result: T
    request.onsuccess = () => { result = request.result }
    request.onerror = () => reject(request.error ?? new Error('本地数据库操作失败'))
    transaction.oncomplete = () => {
      db.close()
      if (mode === 'readwrite') notifyStudyLibraryChanged()
      resolve(result)
    }
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('本地数据库事务失败')) }
  })
}


export const agentSessionDb = {
  list: () => withStore<AgentSession[]>('agentSessions', 'readonly', (store) => store.getAll()),
  put: (item: AgentSession) => withStore<IDBValidKey>('agentSessions', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentSessions', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const agentMessageDb = {
  list: () => withStore<AgentMessage[]>('agentMessages', 'readonly', (store) => store.getAll()),
  put: (item: AgentMessage) => withStore<IDBValidKey>('agentMessages', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentMessages', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const agentActionDraftDb = {
  list: () => withStore<AgentActionDraft[]>('agentActionDrafts', 'readonly', (store) => store.getAll()),
  put: (item: AgentActionDraft) => withStore<IDBValidKey>('agentActionDrafts', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentActionDrafts', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const agentToolRunDb = {
  list: () => withStore<AgentToolRun[]>('agentToolRuns', 'readonly', (store) => store.getAll()),
  put: (item: AgentToolRun) => withStore<IDBValidKey>('agentToolRuns', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentToolRuns', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}
export const agentRunDb = {
  list: () => withStore<AgentRun[]>('agentRuns', 'readonly', (store) => store.getAll()),
  put: (item: AgentRun) => withStore<IDBValidKey>('agentRuns', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentRuns', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const agentCaptureJobDb = {
  list: () => withStore<AgentCaptureJob[]>('agentCaptureJobs', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<AgentCaptureJob | undefined>('agentCaptureJobs', 'readonly', (store) => store.get(id)),
  put: (item: AgentCaptureJob) => withStore<IDBValidKey>('agentCaptureJobs', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('agentCaptureJobs', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export async function commitCaptureAssets(input: { note: Note; questionSet?: QuestionSet; job: AgentCaptureJob; toolRun: AgentToolRun; draft?: AgentActionDraft; run?: AgentRun }) {
  const db = await openDatabase()
  const stores: StoreName[] = ['notes', 'agentCaptureJobs', 'agentToolRuns']
  if (input.questionSet) stores.push('questionSets')
  if (input.draft) stores.push('agentActionDrafts')
  if (input.run) stores.push('agentRuns')
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(stores, 'readwrite')
    transaction.objectStore('notes').put(input.note)
    if (input.questionSet) transaction.objectStore('questionSets').put(input.questionSet)
    transaction.objectStore('agentCaptureJobs').put(input.job)
    transaction.objectStore('agentToolRuns').put(input.toolRun)
    if (input.draft) transaction.objectStore('agentActionDrafts').put(input.draft)
    if (input.run) transaction.objectStore('agentRuns').put(input.run)
    transaction.oncomplete = () => { db.close(); notifyStudyLibraryChanged(); window.dispatchEvent(new CustomEvent('agent-drafts-updated')); resolve() }
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('自动归档事务失败')) }
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('自动归档事务被取消')) }
  })
}

export async function undoCaptureAssets(input: { job: AgentCaptureJob; nextQuestionSet?: QuestionSet; deleteQuestionSet?: boolean; toolRun: AgentToolRun }) {
  if (!input.job.noteId) throw new Error('找不到可撤销的原文笔记。')
  const db = await openDatabase()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['notes', 'questionSets', 'agentCaptureJobs', 'agentToolRuns'], 'readwrite')
    transaction.objectStore('notes').delete(input.job.noteId!)
    if (input.job.questionSetId) {
      if (input.deleteQuestionSet) transaction.objectStore('questionSets').delete(input.job.questionSetId)
      else if (input.nextQuestionSet) transaction.objectStore('questionSets').put(input.nextQuestionSet)
    }
    transaction.objectStore('agentCaptureJobs').put({ ...input.job, status: 'reverted', revertedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
    transaction.objectStore('agentToolRuns').put(input.toolRun)
    transaction.oncomplete = () => { db.close(); notifyStudyLibraryChanged(); resolve() }
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('撤销归档事务失败')) }
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('撤销归档事务被取消')) }
  })
}
export const archiveDb = {
  list: () => withStore<ArchiveItem[]>('archiveItems', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<ArchiveItem | undefined>('archiveItems', 'readonly', (store) => store.get(id)),
  put: (item: ArchiveItem) => withStore<IDBValidKey>('archiveItems', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('archiveItems', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const questionSetDb = {
  list: () => withStore<QuestionSet[]>('questionSets', 'readonly', (store) => store.getAll()),
  put: (item: QuestionSet) => withStore<IDBValidKey>('questionSets', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('questionSets', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const attachmentDb = {
  list: () => withStore<MistakeAttachment[]>('mistakeAttachments', 'readonly', (store) => store.getAll()),
  put: (item: MistakeAttachment) => withStore<IDBValidKey>('mistakeAttachments', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('mistakeAttachments', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const noteDb = {
  list: () => withStore<Note[]>('notes', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<Note | undefined>('notes', 'readonly', (store) => store.get(id)),
  put: (item: Note) => withStore<IDBValidKey>('notes', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('notes', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const noteAssetDb = {
  list: () => withStore<NoteAsset[]>('noteAssets', 'readonly', (store) => store.getAll()),
  put: (item: NoteAsset) => withStore<IDBValidKey>('noteAssets', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('noteAssets', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const noteSyncLinkDb = {
  list: () => withStore<NoteSyncLink[]>('noteSyncLinks', 'readonly', (store) => store.getAll()),
  put: (item: NoteSyncLink) => withStore<IDBValidKey>('noteSyncLinks', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('noteSyncLinks', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const noteAiJobDb = {
  list: () => withStore<AiJob[]>('noteAiJobs', 'readonly', (store) => store.getAll()),
  put: (item: AiJob) => withStore<IDBValidKey>('noteAiJobs', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('noteAiJobs', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const syncConflictDb = {
  list: () => withStore<SyncConflictDraft[]>('syncConflictDrafts', 'readonly', (store) => store.getAll()),
  put: (item: SyncConflictDraft) => withStore<IDBValidKey>('syncConflictDrafts', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('syncConflictDrafts', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const studyCardDb = {
  list: () => withStore<StudyCard[]>('studyCards', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<StudyCard | undefined>('studyCards', 'readonly', (store) => store.get(id)),
  put: (item: StudyCard) => withStore<IDBValidKey>('studyCards', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('studyCards', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const explorationSessionDb = {
  list: () => withStore<ExplorationSession[]>('explorationSessions', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<ExplorationSession | undefined>('explorationSessions', 'readonly', (store) => store.get(id)),
  put: (item: ExplorationSession) => withStore<IDBValidKey>('explorationSessions', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('explorationSessions', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const explorationNodeDb = {
  list: () => withStore<ExplorationNode[]>('explorationNodes', 'readonly', (store) => store.getAll()),
  put: (item: ExplorationNode) => withStore<IDBValidKey>('explorationNodes', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('explorationNodes', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const explorationEdgeDb = {
  list: () => withStore<ExplorationEdge[]>('explorationEdges', 'readonly', (store) => store.getAll()),
  put: (item: ExplorationEdge) => withStore<IDBValidKey>('explorationEdges', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('explorationEdges', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const termAnnotationDb = {
  list: () => withStore<TermAnnotation[]>('termAnnotations', 'readonly', (store) => store.getAll()),
  put: (item: TermAnnotation) => withStore<IDBValidKey>('termAnnotations', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('termAnnotations', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const textSelectionDb = {
  list: () => withStore<TextSelectionSource[]>('textSelectionSources', 'readonly', (store) => store.getAll()),
  put: (item: TextSelectionSource) => withStore<IDBValidKey>('textSelectionSources', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('textSelectionSources', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const selectionDraftDb = {
  list: () => withStore<SelectionActionDraft[]>('selectionActionDrafts', 'readonly', (store) => store.getAll()),
  put: (item: SelectionActionDraft) => withStore<IDBValidKey>('selectionActionDrafts', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('selectionActionDrafts', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const recitePackDb = {
  list: () => withStore<RecitePack[]>('recitePacks', 'readonly', (store) => store.getAll()),
  get: (id: string) => withStore<RecitePack | undefined>('recitePacks', 'readonly', (store) => store.get(id)),
  put: (item: RecitePack) => withStore<IDBValidKey>('recitePacks', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('recitePacks', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const reciteItemDb = {
  list: () => withStore<ReciteItem[]>('reciteItems', 'readonly', (store) => store.getAll()),
  put: (item: ReciteItem) => withStore<IDBValidKey>('reciteItems', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('reciteItems', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const modelTaskAssignmentDb = {
  list: () => withStore<ModelTaskAssignment[]>('modelTaskAssignments', 'readonly', (store) => store.getAll()),
  put: (item: ModelTaskAssignment) => withStore<IDBValidKey>('modelTaskAssignments', 'readwrite', (store) => store.put(item)),
  delete: (task: string) => withStore<undefined>('modelTaskAssignments', 'readwrite', (store) => store.delete(task) as IDBRequest<undefined>),
}


export const learningEvidenceDb = {
  list: () => withStore<LearningEvidence[]>('learningEvidence', 'readonly', (store) => store.getAll()),
  put: (item: LearningEvidence) => withStore<IDBValidKey>('learningEvidence', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('learningEvidence', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const learningAssetLinkDb = {
  list: () => withStore<LearningAssetLink[]>('learningAssetLinks', 'readonly', (store) => store.getAll()),
  put: (item: LearningAssetLink) => withStore<IDBValidKey>('learningAssetLinks', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('learningAssetLinks', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}

export const toolExecutionDb = {
  list: () => withStore<ToolExecution[]>('toolExecutions', 'readonly', (store) => store.getAll()),
  put: (item: ToolExecution) => withStore<IDBValidKey>('toolExecutions', 'readwrite', (store) => store.put(item)),
  delete: (id: string) => withStore<undefined>('toolExecutions', 'readwrite', (store) => store.delete(id) as IDBRequest<undefined>),
}



export async function commitAgentToolMutation(input: {
  puts: Array<{ store: string; value: Record<string, unknown> }>
  evidence: LearningEvidence[]
  links: LearningAssetLink[]
  draft: AgentActionDraft
  execution: ToolExecution
  run?: AgentRun
}) {
  const db = await openDatabase()
  const requested = input.puts.map((entry) => entry.store as StoreName)
  const stores = new Set<StoreName>([...requested, 'agentActionDrafts', 'toolExecutions'])
  if (input.evidence.length) stores.add('learningEvidence')
  if (input.links.length) stores.add('learningAssetLinks')
  if (input.run) stores.add('agentRuns')
  for (const store of stores) {
    if (!db.objectStoreNames.contains(store)) {
      db.close()
      throw new Error(`本地数据库缺少 ${store} 仓库，请刷新页面后重试。`)
    }
  }
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction([...stores], 'readwrite')
    for (const entry of input.puts) transaction.objectStore(entry.store).put(entry.value)
    for (const evidence of input.evidence) transaction.objectStore('learningEvidence').put(evidence)
    for (const link of input.links) transaction.objectStore('learningAssetLinks').put(link)
    transaction.objectStore('agentActionDrafts').put(input.draft)
    transaction.objectStore('toolExecutions').put(input.execution)
    if (input.run) transaction.objectStore('agentRuns').put(input.run)
    transaction.oncomplete = () => { db.close(); notifyStudyLibraryChanged(); resolve() }
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Agent 工具事务失败')) }
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Agent 工具事务被取消')) }
  })
}
/** 在单个事务中原子写入多个 store */
export function atomicMultiPut(entries: Array<{ store: StoreName; value: Record<string, unknown> }>): Promise<void> {
  return new Promise<void>(async (resolve, reject) => {
    try {
      const db = await openDatabase()
      const storeNames = [...new Set(entries.map((e) => e.store))]
      const transaction = db.transaction(storeNames, 'readwrite')
      transaction.oncomplete = () => { db.close(); resolve() }
      transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('原子写入事务失败')) }
      transaction.onabort = () => { db.close(); reject(new Error('原子写入事务被中止')) }
      for (const entry of entries) {
        transaction.objectStore(entry.store).put(entry.value)
      }
    } catch (error) {
      reject(error instanceof Error ? error : new Error('原子写入失败'))
    }
  })
}

export async function exportArchiveManifest(): Promise<string> {
  const [items, sets, attachments, notes, assets, cards, sessions, nodes, edges, recitePacks, reciteItems] = await Promise.all([archiveDb.list(), questionSetDb.list(), attachmentDb.list(), noteDb.list(), noteAssetDb.list(), studyCardDb.list(), explorationSessionDb.list(), explorationNodeDb.list(), explorationEdgeDb.list(), recitePackDb.list(), reciteItemDb.list()])
  return JSON.stringify({ exportedAt: new Date().toISOString(), archiveItems: items.map(({ blob: _blob, ...item }) => item), questionSets: sets.map((set) => ({ ...set, questionCount: set.questions.length })), mistakeAttachments: attachments, notes, noteAssets: assets.map(({ blob: _blob, ...item }) => item), studyCards: cards, explorationSessions: sessions, explorationNodes: nodes, explorationEdges: edges, recitePacks, reciteItems }, null, 2)
}










