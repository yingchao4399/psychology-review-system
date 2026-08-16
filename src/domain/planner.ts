import type { DailyPlan, DailyTask, KnowledgePoint, Question, StorageState, SubjectChapter, TimeSlot } from '../types'
import { addDays } from './date'
import { chapterProgress } from './progress'
import { isDue } from './review'
import { activeSubjects, subjectForChapter, subjectName } from './subjects'

function taskId(date: string, type: DailyTask['type'], targetId: string, slot: TimeSlot): string {
  return `${date}:${slot}:${type}:${targetId}`
}

export function generatePlan(state: StorageState, date: string, chapters: SubjectChapter[], points: KnowledgePoint[], questions: Question[]): DailyPlan {
  const slots = state.settings?.slots ?? { morning: 30, afternoon: 30, evening: 30 }
  const budget = Math.max(0, Math.min(960, slots.morning + slots.afternoon + slots.evening))
  const previousDate = addDays(date, -1)
  const previousTasks = state.plans[previousDate]?.tasks.filter((task) => !task.completed) ?? []
  const tasks: DailyTask[] = []
  const slotOrder: TimeSlot[] = ['morning', 'afternoon', 'evening']
  const slotRemaining: Record<TimeSlot, number> = { ...slots }
  let remaining = budget

  const enabledSubjectIds = new Set(activeSubjects(state).map((subject) => subject.id))
  const activeChapters = chapters.filter((chapter) => enabledSubjectIds.has(chapter.subjectId ?? subjectForChapter(chapter.id)))
  const activePoints = points.filter((point) => enabledSubjectIds.has(point.subjectId ?? subjectForChapter(point.chapterId)))
  const activeQuestions = questions.filter((question) => enabledSubjectIds.has(question.subjectId ?? subjectForChapter(question.chapterId)))

  const pushTask = (task: Omit<DailyTask, 'id' | 'slot' | 'date'>) => {
    let left = task.minutes
    for (const slot of slotOrder) {
      if (left <= 0 || slotRemaining[slot] <= 0) continue
      const minutes = Math.min(left, slotRemaining[slot])
      tasks.push({ ...task, id: taskId(date, task.type, task.targetId, slot), date, slot, minutes })
      slotRemaining[slot] -= minutes
      left -= minutes
    }
    return task.minutes - left
  }

  for (const previous of previousTasks) {
    if (remaining < 10) break
    const minutes = Math.min(previous.minutes, remaining)
    const used = pushTask({ ...previous, minutes, completed: false, carriedFrom: previousDate })
    remaining -= used
  }

  const due = state.mistakes.filter((mistake) => isDue(mistake, date) && activeQuestions.some((question) => question.id === mistake.questionId))
  const incompletePoints = activePoints.filter((point) => !state.knowledgeProgress[point.id])
  const weakChapter = [...activeChapters].sort((a, b) => chapterProgress(state, a.id, points, questions) - chapterProgress(state, b.id, points, questions))[0]
  const weakSubjectId = weakChapter ? weakChapter.subjectId ?? subjectForChapter(weakChapter.id) : activeSubjects(state)[0]?.id
  const weakSubjectName = subjectName(state.subjects, weakSubjectId)
  const categories = [due.length > 0, Boolean(weakChapter), incompletePoints.length > 0]
  const activeWeight = (categories[0] ? 0.4 : 0) + (categories[1] ? 0.3 : 0) + (categories[2] ? 0.3 : 0)
  const planningBudget = remaining
  const allocation = (weight: number) => activeWeight ? Math.max(10, Math.round(planningBudget * weight / activeWeight)) : 0

  if (due.length && remaining >= 10) {
    const minutes = Math.min(remaining, allocation(0.4))
    remaining -= pushTask({ type: 'review', title: `复习 ${due.length} 道到期错题`, minutes, targetId: 'due', subjectId: weakSubjectId, completed: false })
  }
  if (weakChapter && remaining >= 10) {
    const minutes = Math.min(remaining, allocation(0.3))
    remaining -= pushTask({ type: 'practice', title: `薄弱强化：${weakSubjectName} · ${weakChapter.title}`, minutes, targetId: weakChapter.id, subjectId: weakSubjectId, chapterId: weakChapter.id, completed: false })
  }
  const nextPoint = incompletePoints.find((point) => point.chapterId === weakChapter?.id) ?? incompletePoints[0]
  if (nextPoint && remaining >= 10) {
    const minutes = remaining
    const subjectId = nextPoint.subjectId ?? subjectForChapter(nextPoint.chapterId)
    remaining -= pushTask({ type: 'learn', title: `学习：${subjectName(state.subjects, subjectId)} · ${nextPoint.title}`, minutes, targetId: nextPoint.id, subjectId, chapterId: nextPoint.chapterId, completed: false })
  }
  if (!tasks.some((task) => task.type === 'explore') && weakChapter && budget >= 60) {
    let slot = slotOrder.find((item) => slotRemaining[item] >= 10)
    let minutes = slot ? Math.min(15, slotRemaining[slot]) : 0
    if (!slot) {
      const donor = tasks.find((task) => task.chapterId === weakChapter.id && task.minutes > 20) ?? tasks.find((task) => task.minutes > 20)
      if (donor) {
        donor.minutes -= 10
        slot = donor.slot
        minutes = 10
      }
    }
    if (slot) {
      tasks.push({ id: taskId(date, 'explore', weakChapter.id, slot), date, slot, type: 'explore', title: `探索复盘：${weakSubjectName} · ${weakChapter.title}`, minutes, targetId: weakChapter.id, subjectId: weakSubjectId, chapterId: weakChapter.id, completed: false })
      slotRemaining[slot] -= minutes
    }
  }
  if (!tasks.some((task) => task.type === 'recite') && budget >= 75) {
    let slot = slotOrder.find((item) => slotRemaining[item] >= 10)
    let minutes = slot ? Math.min(10, slotRemaining[slot]) : 0
    if (!slot) {
      const donor = tasks.find((task) => task.minutes > 20)
      if (donor) {
        donor.minutes -= 10
        slot = donor.slot
        minutes = 10
      }
    }
    if (slot) tasks.push({ id: taskId(date, 'recite', 'daily-pack', slot), date, slot, type: 'recite', title: '背诵包复盘', minutes, targetId: 'daily-pack', subjectId: weakSubjectId, completed: false })
  }

  return { date, generatedAt: new Date().toISOString(), budgetMinutes: budget, tasks }
}

export function taskHref(task: DailyTask): string {
  if (task.type === 'review') return '/practice?mode=due'
  if (task.type === 'practice') return `/practice?chapter=${task.chapterId ?? ''}`
  if (task.type === 'note') return '/notes'
  if (task.type === 'explore') return `/explore?chapter=${task.chapterId ?? ''}`
  if (task.type === 'recite') return '/recite'
  return `/knowledge?point=${task.targetId}`
}
