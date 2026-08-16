import { useState } from 'react'
import { loadState, saveState } from '../storage'
import type { StorageState } from '../types'

export function useStudyStore() {
  const [state, setState] = useState<StorageState>(loadState)

  const update = (next: StorageState | ((current: StorageState) => StorageState)) => {
    setState((current) => {
      const value = typeof next === 'function' ? next(current) : next
      saveState(value)
      return value
    })
  }

  return { state, update }
}
