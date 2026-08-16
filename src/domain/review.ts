import { addDays } from './date'
import type { MistakeRecord } from '../types'

export const REVIEW_INTERVALS = [1, 3, 7, 14] as const

export function createMistake(questionId: string, date: string, timestamp: string): MistakeRecord {
  return {
    questionId,
    status: 'learning',
    reviewStage: 0,
    consecutiveCorrect: 0,
    nextReviewDate: addDays(date, 1),
    createdAt: timestamp,
    history: [{ date, correct: false, stageAfter: 0 }],
  }
}

export function applyReview(record: MistakeRecord, correct: boolean, date: string, timestamp: string): MistakeRecord {
  if (!correct) {
    return {
      ...record,
      status: 'learning',
      reviewStage: 0,
      consecutiveCorrect: 0,
      nextReviewDate: addDays(date, 1),
      lastReviewedAt: timestamp,
      history: [...record.history, { date, correct: false, stageAfter: 0 }],
    }
  }

  const consecutiveCorrect = record.consecutiveCorrect + 1
  const reviewStage = Math.min(record.reviewStage + 1, REVIEW_INTERVALS.length)
  const mastered = consecutiveCorrect >= 3 && reviewStage >= 3
  const interval = REVIEW_INTERVALS[Math.min(reviewStage, REVIEW_INTERVALS.length - 1)]
  return {
    ...record,
    status: mastered ? 'mastered' : 'reviewing',
    reviewStage,
    consecutiveCorrect,
    nextReviewDate: mastered ? '' : addDays(date, interval),
    lastReviewedAt: timestamp,
    history: [...record.history, { date, correct: true, stageAfter: reviewStage }],
  }
}

export function isDue(record: MistakeRecord, date: string): boolean {
  return record.status !== 'mastered' && record.nextReviewDate <= date
}
