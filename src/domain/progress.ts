import type { ActivityRecord, AnswerRecord, DailySummary, KnowledgePoint, Question, StorageState, SubjectChapter } from '../types'
import { lastSevenDays } from './date'

export function chapterProgress(state: StorageState, chapterId: string, points: KnowledgePoint[], questions: Question[]): number {
  const chapterPoints = points.filter((point) => point.chapterId === chapterId)
  const pointRatio = chapterPoints.length ? chapterPoints.filter((point) => state.knowledgeProgress[point.id]).length / chapterPoints.length : 0
  const chapterQuestions = questions.filter((question) => question.chapterId === chapterId)
  const latest = latestAnswers(state.answers)
  const masteredRatio = chapterQuestions.length ? chapterQuestions.filter((question) => latest.get(question.id)?.correct).length / chapterQuestions.length : 0
  return Math.round((pointRatio * 0.4 + masteredRatio * 0.6) * 100)
}

export function overallProgress(state: StorageState, chapters: SubjectChapter[], points: KnowledgePoint[], questions: Question[]): number {
  if (!chapters.length) return 0
  return Math.round(chapters.reduce((sum, chapter) => sum + chapterProgress(state, chapter.id, points, questions), 0) / chapters.length)
}

export function latestAnswers(answers: AnswerRecord[]): Map<string, AnswerRecord> {
  const latest = new Map<string, AnswerRecord>()
  answers.forEach((answer) => {
    const previous = latest.get(answer.questionId)
    if (!previous || previous.answeredAt < answer.answeredAt) latest.set(answer.questionId, answer)
  })
  return latest
}

export function summarizeDay(state: StorageState, date: string): DailySummary {
  const answers = state.answers.filter((answer) => answer.date === date)
  const activities = state.activities.filter((activity) => activity.date === date)
  const plan = state.plans[date]
  return {
    date,
    minutes: activities.reduce((sum, activity) => sum + activity.minutes, 0),
    questions: answers.length,
    correct: answers.filter((answer) => answer.correct).length,
    tasks: plan?.tasks.filter((task) => task.completed).length ?? 0,
  }
}

export function weeklySummaries(state: StorageState, today: string): DailySummary[] {
  return lastSevenDays(today).map((date) => summarizeDay(state, date))
}

export function totalStudyMinutes(activities: ActivityRecord[]): number {
  return activities.reduce((sum, activity) => sum + activity.minutes, 0)
}
