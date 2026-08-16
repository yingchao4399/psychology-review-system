import type { KnowledgePoint, Question } from '../types'
import { subjectForChapter } from '../domain/subjects'

export interface FactSeed {
  term: string
  definition: string
  importance: KnowledgePoint['importance']
  difficulty: Question['difficulty']
  frequency: Question['frequency']
}

export interface ChapterContent {
  chapterId: string
  subjectId?: string
  facts: FactSeed[]
}

function choices(correct: string, distractors: string[], answer: number): string[] {
  const result = distractors.slice(0, 3)
  result.splice(answer, 0, correct)
  return result
}

export function buildChapterContent(content: ChapterContent): { knowledgePoints: KnowledgePoint[]; questions: Question[] } {
  const subjectId = content.subjectId ?? subjectForChapter(content.chapterId)
  const knowledgePoints = content.facts.map((fact, index): KnowledgePoint => ({
    id: `${content.chapterId}-kp-${index + 1}`,
    subjectId,
    chapterId: content.chapterId,
    title: fact.term,
    summary: fact.definition,
    importance: fact.importance,
  }))
  const questions = content.facts.flatMap((fact, index): Question[] => {
    const next = (offset: number) => content.facts[(index + offset) % content.facts.length]
    const answerA = index % 4
    const answerB = (index + 2) % 4
    const knowledgePointId = `${content.chapterId}-kp-${index + 1}`
    return [
      {
        id: `${content.chapterId}-q-${index * 2 + 1}`,
        subjectId,
        chapterId: content.chapterId,
        knowledgePointId,
        type: 'single',
        stem: `下列哪一项最准确地描述了“${fact.term}”？`,
        options: choices(fact.definition, [next(1).definition, next(2).definition, next(3).definition], answerA),
        answer: answerA,
        explanation: `${fact.term}：${fact.definition}`,
        tags: [fact.term],
        difficulty: fact.difficulty,
        frequency: fact.frequency,
        sourceType: '原创复习题',
      },
      {
        id: `${content.chapterId}-q-${index * 2 + 2}`,
        subjectId,
        chapterId: content.chapterId,
        knowledgePointId,
        type: 'single',
        stem: `“${fact.definition}”对应的心理学概念是：`,
        options: choices(fact.term, [next(1).term, next(2).term, next(3).term], answerB),
        answer: answerB,
        explanation: `该表述对应${fact.term}。${fact.definition}`,
        tags: [fact.term],
        difficulty: fact.difficulty,
        frequency: fact.frequency,
        sourceType: '原创复习题',
      },
    ]
  })
  return { knowledgePoints, questions }
}
