import { PENDING_SUBJECT_ID, subjectForChapter, subjectName } from './subjects'
import type { ArchiveItem, ClassifiableItem, ClassificationPatch, Note, Question, QuestionSet, ReciteItem, StorageState, StudyCard, StudySubject, SubjectPlanCoverage } from '../types'

export interface ClassificationLibrary {
  archiveItems: ArchiveItem[]
  questionSets: QuestionSet[]
  notes?: Note[]
  studyCards?: StudyCard[]
  reciteItems?: ReciteItem[]
  questions?: Question[]
}

export function isPendingSubject(subjectId?: string) {
  return !subjectId || subjectId === PENDING_SUBJECT_ID
}

function pending(item: { subjectId?: string }) {
  return isPendingSubject(item.subjectId)
}

function classifyQuestion(question: Question, questionSetId?: string): ClassifiableItem | null {
  if (!pending(question)) return null
  return {
    id: `question:${questionSetId ?? question.questionSetId ?? 'builtin'}:${question.id}`,
    type: 'question',
    title: question.stem,
    subjectId: question.subjectId,
    chapterId: question.chapterId,
    knowledgePointId: question.knowledgePointId,
    questionSetId: questionSetId ?? question.questionSetId,
    sourceId: question.id,
    createdAt: question.id,
    detail: questionSetId ? '导入题库' : question.sourceType,
  }
}

export function collectPendingClassifications(state: StorageState, library: ClassificationLibrary): ClassifiableItem[] {
  const importedQuestions = library.questionSets.flatMap((set) => set.questions.map((question) => classifyQuestion(question, set.id)).filter((item): item is ClassifiableItem => Boolean(item)))
  const builtInOrExternalQuestions = (library.questions ?? []).map((question) => classifyQuestion(question, question.questionSetId)).filter((item): item is ClassifiableItem => Boolean(item))
  const archiveItems = library.archiveItems.filter(pending).map((item) => ({
    id: `archive:${item.id}`,
    type: 'archive' as const,
    title: item.name,
    subjectId: item.subjectId,
    chapterId: item.chapterId,
    sourceId: item.id,
    createdAt: item.createdAt,
    detail: `${item.folder} · ${Math.round(item.size / 1024)}KB`,
  }))
  const notes = (library.notes ?? []).filter(pending).map((note) => ({
    id: `note:${note.id}`,
    type: 'note' as const,
    title: note.title,
    subjectId: note.subjectId,
    chapterId: note.chapterId,
    sourceId: note.id,
    createdAt: note.createdAt,
    detail: `${note.blocks.length} 个块`,
  }))
  const cards = (library.studyCards ?? []).filter(pending).map((card) => ({
    id: `studyCard:${card.id}`,
    type: 'studyCard' as const,
    title: card.title,
    subjectId: card.subjectId,
    chapterId: card.chapterId,
    sourceId: card.id,
    createdAt: card.createdAt,
    detail: card.tags.slice(0, 2).join('、') || card.sourceType,
  }))
  const reciteItems = (library.reciteItems ?? []).filter(pending).map((item) => ({
    id: `reciteItem:${item.id}`,
    type: 'reciteItem' as const,
    title: item.title,
    subjectId: item.subjectId,
    chapterId: item.chapterId,
    sourceId: item.id,
    createdAt: item.createdAt,
    detail: item.tags.slice(0, 2).join('、') || item.sourceType,
  }))
  const questionById = new Map([...(library.questions ?? []), ...library.questionSets.flatMap((set) => set.questions)].map((question) => [question.id, question]))
  const mistakes = state.mistakes.map((mistake) => ({ mistake, question: questionById.get(mistake.questionId) })).filter((item) => item.question && pending(item.question)).map(({ mistake, question }) => ({
    id: `mistake:${mistake.questionId}`,
    type: 'mistake' as const,
    title: question?.stem ?? mistake.questionId,
    subjectId: question?.subjectId,
    chapterId: question?.chapterId,
    knowledgePointId: question?.knowledgePointId,
    sourceId: mistake.questionId,
    createdAt: mistake.createdAt,
    detail: '错题记录',
  }))
  return [...importedQuestions, ...builtInOrExternalQuestions, ...archiveItems, ...notes, ...cards, ...reciteItems, ...mistakes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function patchQuestion(question: Question, patch: ClassificationPatch): Question {
  return { ...question, subjectId: patch.subjectId, chapterId: patch.chapterId ?? question.chapterId, knowledgePointId: patch.knowledgePointId ?? question.knowledgePointId }
}

export function applyClassificationPatch<T extends { subjectId?: string; chapterId?: string; knowledgePointId?: string }>(item: T, patch: ClassificationPatch): T {
  return { ...item, subjectId: patch.subjectId, chapterId: patch.chapterId ?? item.chapterId, knowledgePointId: patch.knowledgePointId ?? item.knowledgePointId }
}

export function subjectPlanCoverage(state: StorageState, library: ClassificationLibrary, subjects: StudySubject[]): SubjectPlanCoverage[] {
  const allQuestions = [...(library.questions ?? []), ...library.questionSets.flatMap((set) => set.questions)]
  const answered = new Map(state.answers.map((answer) => [answer.questionId, answer]))
  return subjects.map((subject) => {
    const belongs = (item: { subjectId?: string; chapterId?: string }) => (item.subjectId ?? subjectForChapter(item.chapterId)) === subject.id
    const subjectQuestions = allQuestions.filter(belongs)
    const noteCount = (library.notes ?? []).filter(belongs).length
    const archiveCount = library.archiveItems.filter(belongs).length
    const reciteCount = (library.reciteItems ?? []).filter(belongs).length
    const mistakeCount = state.mistakes.filter((mistake) => subjectQuestions.some((question) => question.id === mistake.questionId)).length
    const answeredCount = subjectQuestions.filter((question) => answered.has(question.id)).length
    const wrongCount = state.answers.filter((answer) => !answer.correct && subjectQuestions.some((question) => question.id === answer.questionId)).length
    const signals = [subjectQuestions.length > 0, noteCount > 0, archiveCount > 0, reciteCount > 0]
    const coverageRate = Math.round((signals.filter(Boolean).length / signals.length) * 100)
    const row: SubjectPlanCoverage = {
      subjectId: subject.id,
      subjectName: subjectName(subjects, subject.id),
      enabled: subject.enabled,
      estimatedMinutes: subject.estimatedMinutes,
      questionCount: subjectQuestions.length,
      noteCount,
      archiveCount,
      mistakeCount,
      reciteCount,
      answeredCount,
      wrongCount,
      coverageRate,
      warnings: [],
    }
    return { ...row, warnings: subjectGapWarnings(row) }
  })
}

export function subjectGapWarnings(row: Omit<SubjectPlanCoverage, 'warnings'>): string[] {
  const warnings: string[] = []
  if (!row.questionCount) warnings.push('缺题库')
  if (!row.noteCount) warnings.push('缺笔记')
  if (!row.archiveCount) warnings.push('缺资料')
  if (!row.reciteCount) warnings.push('未进背诵包')
  if (row.answeredCount >= 3 && row.wrongCount / row.answeredCount >= 0.4) warnings.push('错题率偏高')
  return warnings
}
