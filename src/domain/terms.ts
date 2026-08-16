import type { ExamCode, KnowledgePoint, MistakeRecord, Question, TermEntry, TextSelectionSource, TextSelectionSourceType } from '../types'

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function buildTermEntries(points: KnowledgePoint[]): TermEntry[] {
  return points.map((point) => ({
    id: `term-${point.id}`,
    term: point.title,
    aliases: point.title.split(/[、，,\s]+/).filter((item) => item.length >= 2 && item !== point.title),
    chapterId: point.chapterId,
    knowledgePointId: point.id,
    summary: point.summary,
    importance: point.importance,
  }))
}

export function annotateTerms(text: string, entries: TermEntry[]) {
  const sorted = entries
    .flatMap((entry) => [entry.term, ...entry.aliases].map((term) => ({ entry, term })))
    .filter((item) => item.term.length >= 2)
    .sort((a, b) => b.term.length - a.term.length)
  const ranges: Array<{ term: TermEntry; text: string; start: number; end: number }> = []
  const occupied = new Set<number>()
  for (const item of sorted) {
    let start = text.indexOf(item.term)
    while (start >= 0) {
      const end = start + item.term.length
      const overlaps = Array.from({ length: end - start }, (_, index) => start + index).some((index) => occupied.has(index))
      if (!overlaps) {
        ranges.push({ term: item.entry, text: text.slice(start, end), start, end })
        for (let index = start; index < end; index += 1) occupied.add(index)
      }
      start = text.indexOf(item.term, end)
    }
  }
  return ranges.sort((a, b) => a.start - b.start)
}

export function explainTerm(term: TermEntry, questions: Question[], mistakes: MistakeRecord[]) {
  const relatedQuestions = questions.filter((question) => question.knowledgePointId === term.knowledgePointId)
  const wrongCount = mistakes.filter((mistake) => relatedQuestions.some((question) => question.id === mistake.questionId) && mistake.status !== 'mastered').length
  return {
    title: term.term,
    summary: term.summary,
    chapterId: term.chapterId,
    importance: term.importance,
    relatedQuestionCount: relatedQuestions.length,
    wrongCount,
    advice: wrongCount
      ? '这个术语已有相关错题，建议先做易混辨析，再加入背诵包滚动复盘。'
      : '建议用“定义—机制—例子—考法”压缩成自己的表达，再生成一道例题自测。',
  }
}

export function createSelectionSource(input: { sourceType: TextSelectionSourceType; sourceId: string; text: string; examCode: ExamCode; subjectId?: string; chapterId?: string; customExamCode?: string }): TextSelectionSource {
  return { id: uid('selection'), sourceType: input.sourceType, sourceId: input.sourceId, text: input.text.trim(), examCode: input.examCode, customExamCode: input.customExamCode, subjectId: input.subjectId, chapterId: input.chapterId, createdAt: new Date().toISOString() }
}
