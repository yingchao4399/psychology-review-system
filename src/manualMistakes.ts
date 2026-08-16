import { questionSetDb } from './indexedDb'
import type { Question, QuestionSet } from './types'

export const MANUAL_MISTAKE_SET_ID = 'system-manual-mistakes'
export const MANUAL_MISTAKE_SET_NAME = '手工错题'

export function isManualMistakeQuestion(question?: Question | null): question is Question {
  return question != null && (question.questionSetId === MANUAL_MISTAKE_SET_ID || question.sourceType === '用户录入')
}

function createManualSet(): QuestionSet {
  return {
    id: MANUAL_MISTAKE_SET_ID,
    name: MANUAL_MISTAKE_SET_NAME,
    sourceFileName: '系统生成',
    createdAt: new Date().toISOString(),
    questions: [],
    system: true,
  }
}

export async function getManualMistakeSet(): Promise<QuestionSet> {
  const sets = await questionSetDb.list()
  return sets.find((set) => set.id === MANUAL_MISTAKE_SET_ID) ?? createManualSet()
}

export async function putManualQuestion(question: Question): Promise<void> {
  const set = await getManualMistakeSet()
  const nextQuestions = set.questions.some((item) => item.id === question.id)
    ? set.questions.map((item) => item.id === question.id ? question : item)
    : [...set.questions, question]
  await questionSetDb.put({ ...set, name: MANUAL_MISTAKE_SET_NAME, sourceFileName: '系统生成', system: true, questions: nextQuestions })
}

export async function deleteManualQuestion(questionId: string): Promise<void> {
  const set = await getManualMistakeSet()
  await questionSetDb.put({ ...set, questions: set.questions.filter((question) => question.id !== questionId) })
}
