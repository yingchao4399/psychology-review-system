import type { AnswerRecord, ExamCode, KnowledgePoint, Question, ReciteItem, StorageState, StudySubject, SubjectChapter, SubjectProgress, SubjectTemplate } from '../types'
import { latestAnswers } from './progress'

export const GENERAL_SUBJECT_ID = 'general-psychology'
export const PENDING_SUBJECT_ID = 'pending-classification'

export const builtInSubjects: StudySubject[] = [
  { id: GENERAL_SUBJECT_ID, name: '心理学导论/普通心理学', alias: '普心', description: '心理学基础概念、研究方法与普通心理学核心模块。', examCodes: ['312', '347'], enabled: true, order: 1, color: '#4d8f82', estimatedMinutes: 900, isBuiltIn: true, sourceTemplateId: 'core' },
  { id: 'development-psychology', name: '发展心理学', alias: '发展', description: '个体毕生发展、认知发展、社会性发展与发展理论。', examCodes: ['312', '347'], enabled: true, order: 2, color: '#6e9c69', estimatedMinutes: 520, isBuiltIn: true, sourceTemplateId: 'core' },
  { id: 'educational-psychology', name: '教育心理学', alias: '教心', description: '学习理论、教学心理、学习动机与教育情境中的心理规律。', examCodes: ['312'], enabled: true, order: 3, color: '#b6873d', estimatedMinutes: 460, isBuiltIn: true, sourceTemplateId: '312' },
  { id: 'experimental-psychology', name: '实验心理学', alias: '实验', description: '实验设计、变量控制、心理物理法与经典实验范式。', examCodes: ['312', '347'], enabled: true, order: 4, color: '#5b82a6', estimatedMinutes: 520, isBuiltIn: true, sourceTemplateId: 'method' },
  { id: 'psychological-statistics', name: '心理统计', alias: '统计', description: '描述统计、推断统计、相关回归和常用统计检验。', examCodes: ['312', '347'], enabled: true, order: 5, color: '#8a73a6', estimatedMinutes: 520, isBuiltIn: true, sourceTemplateId: 'method' },
  { id: 'psychometrics', name: '心理测量', alias: '测量', description: '信度、效度、常模、测验编制与测验解释。', examCodes: ['312', '347'], enabled: true, order: 6, color: '#4a88a0', estimatedMinutes: 460, isBuiltIn: true, sourceTemplateId: 'method' },
  { id: 'social-psychology', name: '社会心理学', alias: '社会', description: '社会认知、态度、人际关系、群体影响与社会行为。', examCodes: ['347'], enabled: true, order: 7, color: '#4a88a0', estimatedMinutes: 420, isBuiltIn: true, sourceTemplateId: '347' },
  { id: 'personality-psychology', name: '人格心理学', alias: '人格', description: '人格特质、精神分析、人本主义、社会认知与人格测评。', examCodes: ['347'], enabled: true, order: 8, color: '#987a55', estimatedMinutes: 380, isBuiltIn: true, sourceTemplateId: '347' },
  { id: 'abnormal-psychology', name: '变态心理学', alias: '变态', description: '心理障碍分类、症状识别、病因模型与干预思路。', examCodes: ['347'], enabled: true, order: 9, color: '#c35d68', estimatedMinutes: 420, isBuiltIn: true, sourceTemplateId: '347' },
  { id: 'counseling-psychology', name: '心理咨询', alias: '咨询', description: '咨询伦理、咨询关系、主要流派、评估与干预技术。', examCodes: ['347'], enabled: true, order: 10, color: '#7b7f9e', estimatedMinutes: 420, isBuiltIn: true, sourceTemplateId: '347' },
  { id: 'applied-management-psychology', name: '管理/应用心理学', alias: '应用', description: '组织管理、用户研究、人力测评与应用心理方向内容。', examCodes: ['347'], enabled: true, order: 11, color: '#c1785f', estimatedMinutes: 360, isBuiltIn: true, sourceTemplateId: '347' },
  { id: PENDING_SUBJECT_ID, name: '待归类', alias: '未归类', description: '导入或手工录入时暂时无法匹配科目的内容。', examCodes: ['312', '347', 'custom'], enabled: true, order: 99, color: '#91aa9c', estimatedMinutes: 60, isBuiltIn: true, sourceTemplateId: 'system' },
]

export const subjectTemplates: SubjectTemplate[] = [
  { id: 'template-312', name: '312 统考推荐科目', examCode: '312', subjectIds: [GENERAL_SUBJECT_ID, 'development-psychology', 'educational-psychology', 'experimental-psychology', 'psychological-statistics', 'psychometrics'] },
  { id: 'template-347', name: '347 应用心理推荐科目', examCode: '347', subjectIds: [GENERAL_SUBJECT_ID, 'development-psychology', 'social-psychology', 'personality-psychology', 'experimental-psychology', 'psychological-statistics', 'psychometrics', 'abnormal-psychology', 'counseling-psychology', 'applied-management-psychology'] },
]

export const generalChapterSubjectMap: Record<string, string> = {
  intro: GENERAL_SUBJECT_ID,
  perception: GENERAL_SUBJECT_ID,
  consciousness: GENERAL_SUBJECT_ID,
  learning: GENERAL_SUBJECT_ID,
  thinking: GENERAL_SUBJECT_ID,
  motivation: GENERAL_SUBJECT_ID,
  development: 'development-psychology',
  social: 'social-psychology',
  personality: 'personality-psychology',
  'mental-health': 'abnormal-psychology',
}

export function subjectForChapter(chapterId?: string): string {
  return chapterId ? generalChapterSubjectMap[chapterId] ?? PENDING_SUBJECT_ID : PENDING_SUBJECT_ID
}

export function subjectsForExam(examCode: ExamCode): StudySubject[] {
  const template = subjectTemplates.find((item) => item.examCode === examCode)
  const ids = new Set(template?.subjectIds ?? [GENERAL_SUBJECT_ID])
  ids.add(PENDING_SUBJECT_ID)
  return builtInSubjects.map((subject) => ({ ...subject, enabled: ids.has(subject.id), sourceTemplateId: template?.id ?? subject.sourceTemplateId })).sort((a, b) => a.order - b.order)
}

export function activeSubjects(state: Pick<StorageState, 'subjects' | 'settings'>): StudySubject[] {
  const source = state.subjects?.length ? state.subjects : subjectsForExam(state.settings?.examCode ?? '312')
  return source.filter((subject) => subject.enabled).sort((a, b) => a.order - b.order)
}

export function subjectName(subjects: StudySubject[], subjectId?: string): string {
  return subjects.find((subject) => subject.id === subjectId)?.name ?? '待归类'
}

export function enrichModules(chapters: SubjectChapter[]): SubjectChapter[] {
  return chapters.map((chapter) => ({ ...chapter, subjectId: chapter.subjectId ?? subjectForChapter(chapter.id) }))
}

export function subjectProgress(state: StorageState, subject: StudySubject, points: KnowledgePoint[], questions: Question[], reciteItems: ReciteItem[] = []): SubjectProgress {
  const subjectPoints = points.filter((point) => (point.subjectId ?? subjectForChapter(point.chapterId)) === subject.id)
  const pointRatio = subjectPoints.length ? subjectPoints.filter((point) => state.knowledgeProgress[point.id]).length / subjectPoints.length : 0
  const subjectQuestions = questions.filter((question) => (question.subjectId ?? subjectForChapter(question.chapterId)) === subject.id)
  const latest = latestAnswers(state.answers as AnswerRecord[])
  const masteredRatio = subjectQuestions.length ? subjectQuestions.filter((question) => latest.get(question.id)?.correct).length / subjectQuestions.length : 0
  const mistakes = state.mistakes.filter((mistake) => subjectQuestions.some((question) => question.id === mistake.questionId) && mistake.status !== 'mastered')
  const recite = reciteItems.filter((item) => (item.subjectId ?? subjectForChapter(item.chapterId)) === subject.id)
  return {
    subjectId: subject.id,
    progress: Math.round((pointRatio * 0.4 + masteredRatio * 0.6) * 100),
    questionCount: subjectQuestions.length,
    mistakeCount: mistakes.length,
    reciteCount: recite.length,
  }
}

export function subjectImpact(subjectId: string, state: StorageState, points: KnowledgePoint[], questions: Question[], extras: { notes?: Array<{ subjectId?: string; chapterId?: string }>; cards?: Array<{ subjectId?: string; chapterId?: string }>; reciteItems?: Array<{ subjectId?: string; chapterId?: string }> } = {}) {
  const belongs = (value: { subjectId?: string; chapterId?: string }) => (value.subjectId ?? subjectForChapter(value.chapterId)) === subjectId
  return {
    knowledgePoints: points.filter(belongs).length,
    questions: questions.filter(belongs).length,
    mistakes: state.mistakes.filter((mistake) => questions.some((question) => question.id === mistake.questionId && belongs(question))).length,
    notes: extras.notes?.filter(belongs).length ?? 0,
    cards: extras.cards?.filter(belongs).length ?? 0,
    reciteItems: extras.reciteItems?.filter(belongs).length ?? 0,
  }
}
