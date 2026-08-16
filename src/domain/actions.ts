import type { ActivityRecord, StorageState } from '../types'

function activityId(type: string): string {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function completeTask(state: StorageState, date: string, taskId: string, recordActivity = true): StorageState {
  const plan = state.plans[date]
  const task = plan?.tasks.find((item) => item.id === taskId)
  if (!plan || !task || task.completed) return state
  const activity: ActivityRecord = { id: activityId(task.type), date, timestamp: new Date().toISOString(), type: task.type, minutes: task.minutes, subjectId: task.subjectId, chapterId: task.chapterId }
  return {
    ...state,
    plans: { ...state.plans, [date]: { ...plan, tasks: plan.tasks.map((item) => item.id === taskId ? { ...item, completed: true } : item) } },
    activities: recordActivity ? [...state.activities, activity] : state.activities,
  }
}

export function completeMatchingTask(state: StorageState, date: string, type: 'learn' | 'practice' | 'review' | 'note' | 'explore' | 'recite', targetId?: string): StorageState {
  const plan = state.plans[date]
  const task = plan?.tasks.find((item) => !item.completed && item.type === type && (!targetId || item.targetId === targetId || item.chapterId === targetId || item.subjectId === targetId))
  return task ? completeTask(state, date, task.id, false) : state
}

export function addActivity(state: StorageState, activity: Omit<ActivityRecord, 'id' | 'timestamp'>): StorageState {
  return { ...state, activities: [...state.activities, { ...activity, id: activityId(activity.type), timestamp: new Date().toISOString() }] }
}

export function checkIn(state: StorageState, date: string): StorageState {
  if (state.checkIns.includes(date)) return state
  const hasCompletedTask = state.plans[date]?.tasks.some((task) => task.completed)
  if (!hasCompletedTask) return state
  return addActivity({ ...state, checkIns: [...state.checkIns, date] }, { date, type: 'checkin', minutes: 0 })
}
