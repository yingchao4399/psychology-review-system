import { knowledgePoints } from './content'
import { addDays, localDate } from './domain/date'
import { defaultExamCode, normalizeExamCode } from './domain/exam'
import { subjectsForExam, subjectTemplates } from './domain/subjects'
import type { AnswerRecord, ExamSubjectPlan, InstitutionProfile, MistakeRecord, StorageState, StudySubject, UserSettings } from './types'

const KEY_V5 = 'psychology-review-state-v5'
const KEY_V4 = 'psychology-review-state-v4'
const KEY_V3 = 'psychology-review-state-v3'
const KEY_V2 = 'psychology-review-state-v2'
const KEY_V1 = 'psychology-review-stats-v1'

export const emptyState: StorageState = {
  schemaVersion: 5,
  settings: null,
  subjects: subjectsForExam('312'),
  subjectPlans: [],
  institutions: [],
  plans: {},
  knowledgeProgress: {},
  answers: [],
  mistakes: [],
  activities: [],
  checkIns: [],
}

interface LegacyState {
  chapterProgress?: Record<string, number>
  answers?: Array<{ questionId: string; selected: number; correct: boolean; answeredAt: string }>
  mistakes?: Array<{ questionId: string; mastered: boolean; createdAt: string }>
  checkIns?: string[]
  studyMinutes?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeSettings(value: unknown): UserSettings | null {
  if (!isRecord(value) || typeof value.examDate !== 'string') return null
  const programType = value.programType === '专硕' ? '专硕' : '学硕'
  const dailyMinutes = typeof value.dailyMinutes === 'number' ? Math.max(0, Math.min(960, value.dailyMinutes)) : 90
  const oldSlots = isRecord(value.slots) ? value.slots : null
  const slots = oldSlots && typeof oldSlots.morning === 'number' && typeof oldSlots.afternoon === 'number' && typeof oldSlots.evening === 'number'
    ? { morning: oldSlots.morning, afternoon: oldSlots.afternoon, evening: oldSlots.evening }
    : { morning: Math.round(dailyMinutes * .4), afternoon: Math.round(dailyMinutes * .35), evening: dailyMinutes - Math.round(dailyMinutes * .4) - Math.round(dailyMinutes * .35) }
  return {
    examDate: value.examDate,
    dailyMinutes: slots.morning + slots.afternoon + slots.evening,
    candidateName: typeof value.candidateName === 'string' ? value.candidateName : '林同学',
    programType,
    examCode: normalizeExamCode(value.examCode, programType),
    customExamCode: typeof value.customExamCode === 'string' ? value.customExamCode : undefined,
    subjectPlanId: typeof value.subjectPlanId === 'string' ? value.subjectPlanId : undefined,
    slots,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  }
}

function normalizeInstitutions(value: unknown): InstitutionProfile[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRecord).map((item) => {
    const programType = item.programType === '专硕' ? '专硕' : '学硕'
    return {
      id: typeof item.id === 'string' ? item.id : `institution-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: typeof item.name === 'string' && item.name.trim() ? item.name : '未命名院校',
      programType,
      examCode: normalizeExamCode(item.examCode, programType),
      customExamCode: typeof item.customExamCode === 'string' ? item.customExamCode : undefined,
      subjectPlanId: typeof item.subjectPlanId === 'string' ? item.subjectPlanId : undefined,
      officialUrl: typeof item.officialUrl === 'string' ? item.officialUrl : undefined,
      note: typeof item.note === 'string' ? item.note : undefined,
      isPrimary: Boolean(item.isPrimary),
      books: Array.isArray(item.books) ? item.books as InstitutionProfile['books'] : [],
    }
  })
}

function normalizeSubjects(value: unknown, examCode: UserSettings['examCode'] = '312'): StudySubject[] {
  if (!Array.isArray(value)) return subjectsForExam(examCode)
  const fallback = subjectsForExam(examCode)
  const merged = value.filter(isRecord).map((item, index): StudySubject => ({
    id: typeof item.id === 'string' ? item.id : `subject-${index}`,
    name: typeof item.name === 'string' && item.name.trim() ? item.name : '未命名科目',
    alias: typeof item.alias === 'string' ? item.alias : undefined,
    description: typeof item.description === 'string' ? item.description : '',
    examCodes: Array.isArray(item.examCodes) ? item.examCodes.filter((code): code is StudySubject['examCodes'][number] => ['312', '347', 'custom'].includes(String(code))) : ['312', '347'],
    enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
    order: typeof item.order === 'number' ? item.order : index + 1,
    color: typeof item.color === 'string' ? item.color : fallback[index % fallback.length]?.color ?? '#4d8f82',
    estimatedMinutes: typeof item.estimatedMinutes === 'number' ? item.estimatedMinutes : 300,
    isBuiltIn: Boolean(item.isBuiltIn),
    sourceTemplateId: typeof item.sourceTemplateId === 'string' ? item.sourceTemplateId : undefined,
  }))
  const ids = new Set(merged.map((subject) => subject.id))
  fallback.forEach((subject) => { if (!ids.has(subject.id)) merged.push(subject) })
  return merged.sort((a, b) => a.order - b.order)
}

function normalizeSubjectPlans(value: unknown): ExamSubjectPlan[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRecord).map((item, index): ExamSubjectPlan => ({
    id: typeof item.id === 'string' ? item.id : `plan-${index}`,
    name: typeof item.name === 'string' ? item.name : '个人科目方案',
    examCode: ['312', '347', 'custom'].includes(String(item.examCode)) ? item.examCode as ExamSubjectPlan['examCode'] : '312',
    subjectIds: Array.isArray(item.subjectIds) ? item.subjectIds.map(String) : [],
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
  }))
}

function defaultSubjectPlans(): ExamSubjectPlan[] {
  const now = new Date().toISOString()
  return subjectTemplates.map((template) => ({ id: `${template.id}-personal`, name: template.name, examCode: template.examCode, subjectIds: template.subjectIds, updatedAt: now }))
}

function isStorageState(value: unknown): value is StorageState {
  if (!isRecord(value)) return false
  const state = value as Partial<StorageState>
  const settings = state.settings === null || normalizeSettings(state.settings) !== null
  const answers = Array.isArray(state.answers) && state.answers.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.questionId === 'string' && typeof item.correct === 'boolean' && typeof item.date === 'string')
  const mistakes = Array.isArray(state.mistakes) && state.mistakes.every((item) => isRecord(item) && typeof item.questionId === 'string' && ['learning', 'reviewing', 'mastered'].includes(String(item.status)) && typeof item.reviewStage === 'number' && typeof item.nextReviewDate === 'string' && Array.isArray(item.history))
  const activities = Array.isArray(state.activities) && state.activities.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.date === 'string' && typeof item.minutes === 'number')
  const plans = isRecord(state.plans) && Object.values(state.plans).every((plan) => isRecord(plan) && typeof plan.date === 'string' && Array.isArray(plan.tasks) && plan.tasks.every((task) => isRecord(task) && typeof task.id === 'string' && typeof task.minutes === 'number' && typeof task.completed === 'boolean'))
  const institutions = Array.isArray(state.institutions)
  return state.schemaVersion === 5 && settings && answers && mistakes && activities && Array.isArray(state.checkIns) && plans && institutions && isRecord(state.knowledgeProgress) && Array.isArray(state.subjects) && Array.isArray(state.subjectPlans)
}

function migrateProgress(chapterProgress: Record<string, number> = {}) {
  const knowledgeProgress: Record<string, boolean> = {}
  Object.entries(chapterProgress).forEach(([chapterId, progress]) => {
    const points = knowledgePoints.filter((point) => point.chapterId === chapterId)
    points.slice(0, Math.round(points.length * Math.max(0, Math.min(100, progress)) / 100)).forEach((point) => { knowledgeProgress[point.id] = true })
  })
  return knowledgeProgress
}

function migrateLegacy(legacy: LegacyState, settings: UserSettings | null = null): StorageState {
  const today = localDate()
  const now = new Date().toISOString()
  const answers: AnswerRecord[] = (legacy.answers ?? []).map((answer, index) => ({ ...answer, id: `legacy-answer-${index}`, date: answer.answeredAt?.slice(0, 10) || today, durationSeconds: 0 }))
  const mistakes: MistakeRecord[] = (legacy.mistakes ?? []).map((mistake) => ({ questionId: mistake.questionId, status: mistake.mastered ? 'mastered' : 'learning', reviewStage: mistake.mastered ? 3 : 0, consecutiveCorrect: mistake.mastered ? 3 : 0, nextReviewDate: mistake.mastered ? '' : addDays(today, 1), createdAt: mistake.createdAt || now, history: [] }))
  const examCode = settings?.examCode ?? '312'
  return { ...emptyState, settings, subjects: subjectsForExam(examCode), subjectPlans: defaultSubjectPlans(), knowledgeProgress: migrateProgress(legacy.chapterProgress), answers, mistakes, checkIns: legacy.checkIns ?? [], activities: legacy.studyMinutes ? [{ id: 'legacy-time', date: today, timestamp: now, type: 'learn', minutes: legacy.studyMinutes }] : [] }
}

function migrateV2ToV5(old: Record<string, unknown>): StorageState {
  const settings = normalizeSettings(old.settings)
  const examCode = settings?.examCode ?? '312'
  const plans = isRecord(old.plans) ? Object.fromEntries(Object.entries(old.plans).map(([date, plan]) => {
    if (!isRecord(plan) || !Array.isArray(plan.tasks)) return [date, plan]
    return [date, { ...plan, tasks: plan.tasks.map((task, index) => isRecord(task) ? { ...task, id: typeof task.id === 'string' ? task.id : `${date}-task-${index}`, slot: 'afternoon' } : task) }]
  })) : {}
  return {
    ...emptyState,
    settings,
    subjects: normalizeSubjects(old.subjects, examCode),
    subjectPlans: normalizeSubjectPlans(old.subjectPlans).length ? normalizeSubjectPlans(old.subjectPlans) : defaultSubjectPlans(),
    institutions: normalizeInstitutions(old.institutions),
    plans: plans as StorageState['plans'],
    knowledgeProgress: isRecord(old.knowledgeProgress) ? old.knowledgeProgress as Record<string, boolean> : {},
    answers: Array.isArray(old.answers) ? old.answers as AnswerRecord[] : [],
    mistakes: Array.isArray(old.mistakes) ? old.mistakes as MistakeRecord[] : [],
    activities: Array.isArray(old.activities) ? old.activities as StorageState['activities'] : [],
    checkIns: Array.isArray(old.checkIns) ? old.checkIns as string[] : [],
  }
}

function migrateAny(parsed: unknown): StorageState | null {
  if (isStorageState(parsed)) return parsed
  if (!isRecord(parsed)) return null
  if (parsed.schemaVersion === 4 || parsed.schemaVersion === 3 || parsed.schemaVersion === 2) return migrateV2ToV5(parsed)
  return null
}

export function loadState(): StorageState {
  try {
    const current = localStorage.getItem(KEY_V5)
    if (current) {
      const parsed: unknown = JSON.parse(current)
      if (isStorageState(parsed)) return parsed
    }
    const v4 = localStorage.getItem(KEY_V4)
    if (v4) { const migrated = migrateV2ToV5(JSON.parse(v4) as Record<string, unknown>); saveState(migrated); return migrated }
    const v3 = localStorage.getItem(KEY_V3)
    if (v3) { const migrated = migrateV2ToV5(JSON.parse(v3) as Record<string, unknown>); saveState(migrated); return migrated }
    const previous = localStorage.getItem(KEY_V2)
    if (previous) { const migrated = migrateV2ToV5(JSON.parse(previous) as Record<string, unknown>); saveState(migrated); return migrated }
    const legacy = localStorage.getItem(KEY_V1)
    if (legacy) { const migrated = migrateLegacy(JSON.parse(legacy) as LegacyState, { examDate: addDays(localDate(), 150), dailyMinutes: 90, candidateName: '林同学', programType: '学硕', examCode: defaultExamCode('学硕'), slots: { morning: 30, afternoon: 30, evening: 30 }, updatedAt: new Date().toISOString() }); saveState(migrated); return migrated }
  } catch (error) { console.warn('Unable to load saved study data', error) }
  return structuredClone(emptyState)
}

export function saveState(state: StorageState): void {
  try { localStorage.setItem(KEY_V5, JSON.stringify(state)) } catch (error) { console.error('Unable to save study data', error) }
}

export function exportState(state: StorageState): string { return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2) }
export function importState(raw: string): StorageState { const parsed: unknown = JSON.parse(raw); const migrated = migrateAny(parsed); if (!migrated) throw new Error('备份文件格式不正确或版本不受支持'); return migrated }
export function clearState(): StorageState { localStorage.removeItem(KEY_V5); localStorage.removeItem(KEY_V4); localStorage.removeItem(KEY_V3); localStorage.removeItem(KEY_V2); localStorage.removeItem(KEY_V1); return structuredClone(emptyState) }
