import type { ArchiveItem, MistakeAttachment, QuestionSet } from '../types'

export interface LibraryContext {
  archiveItems: ArchiveItem[]
  questionSets: QuestionSet[]
  attachments: MistakeAttachment[]
  loading: boolean
  refresh: () => Promise<void>
}
