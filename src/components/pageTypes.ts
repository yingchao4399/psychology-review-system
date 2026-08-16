import type { StorageState } from '../types'

export interface StudyPageProps {
  state: StorageState
  update: (next: StorageState | ((current: StorageState) => StorageState)) => void
  today: string
}
