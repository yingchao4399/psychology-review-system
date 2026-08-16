import type { SubjectChapter } from '../types'
import { subjectForChapter } from '../domain/subjects'
import { buildChapterContent } from './builder'
import { consciousnessContent } from './consciousness'
import { developmentContent } from './development'
import { introContent } from './intro'
import { learningContent } from './learning'
import { mentalHealthContent } from './mentalHealth'
import { motivationContent } from './motivation'
import { perceptionContent } from './perception'
import { personalityContent } from './personality'
import { socialContent } from './social'
import { thinkingContent } from './thinking'

const baseChapters: SubjectChapter[] = [
  { id: 'intro', index: 1, title: '导论与研究方法', description: '理解心理学的研究对象、方法与科学基础。', color: '#4d8f82', estimatedMinutes: 90 },
  { id: 'perception', index: 2, title: '感觉与知觉', description: '掌握信息加工入口、感觉阈限与知觉组织规律。', color: '#5b82a6', estimatedMinutes: 80 },
  { id: 'consciousness', index: 3, title: '意识与注意', description: '理解意识状态、睡眠、注意资源与选择机制。', color: '#8a73a6', estimatedMinutes: 75 },
  { id: 'learning', index: 4, title: '学习与记忆', description: '建立从条件作用到长时记忆的完整框架。', color: '#c1785f', estimatedMinutes: 110 },
  { id: 'thinking', index: 5, title: '思维与语言', description: '梳理概念、推理、问题解决与语言发展的核心考点。', color: '#b6873d', estimatedMinutes: 85 },
  { id: 'motivation', index: 6, title: '动机与情绪', description: '理解行为背后的需要、目标、动机和情绪体验。', color: '#c35d68', estimatedMinutes: 80 },
  { id: 'development', index: 7, title: '发展心理学', description: '掌握个体一生的认知、社会性与人格发展变化。', color: '#6e9c69', estimatedMinutes: 100 },
  { id: 'social', index: 8, title: '社会心理学', description: '分析社会认知、人际关系、态度与群体行为。', color: '#4a88a0', estimatedMinutes: 90 },
  { id: 'personality', index: 9, title: '人格心理学', description: '比较人格特质、精神分析、人本主义与社会认知取向。', color: '#987a55', estimatedMinutes: 85 },
  { id: 'mental-health', index: 10, title: '心理健康与异常心理', description: '建立心理健康、心理障碍与干预的基础认识。', color: '#7b7f9e', estimatedMinutes: 90 },
]

export const chapters: SubjectChapter[] = baseChapters.map((chapter) => ({ ...chapter, subjectId: subjectForChapter(chapter.id) }))

const content = [introContent, perceptionContent, consciousnessContent, learningContent, thinkingContent, motivationContent, developmentContent, socialContent, personalityContent, mentalHealthContent].map(buildChapterContent)

export const knowledgePoints = content.flatMap((item) => item.knowledgePoints)
export const questions = content.flatMap((item) => item.questions)
