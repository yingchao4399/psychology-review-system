import type { StorageState } from '../types'
import { addDays } from './date'

export function streak(checkIns: string[], today: string): number {
  const dates = new Set(checkIns)
  let value = 0
  let date = today
  while (dates.has(date)) {
    value += 1
    date = addDays(date, -1)
  }
  return value
}

export function answerAccuracy(state: StorageState): number {
  if (!state.answers.length) return 0
  return Math.round(state.answers.filter((answer) => answer.correct).length / state.answers.length * 100)
}
