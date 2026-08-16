import type { ChapterContent } from './builder'

export const learningContent: ChapterContent = { chapterId: 'learning', facts: [
  { term: '经典条件作用', definition: '中性刺激与无条件刺激反复配对后，前者获得引发条件反应的能力。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '操作性条件作用', definition: '行为结果改变该行为未来发生概率的学习过程。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '正强化', definition: '行为后呈现愉快刺激，从而提高该行为发生概率。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '负强化', definition: '行为后移除厌恶刺激，从而提高该行为发生概率。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '工作记忆', definition: '短时间保持并操作信息的容量有限系统。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '精细复述', definition: '把新信息与已有知识建立意义联系以促进长时记忆。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '前摄抑制', definition: '先前学习的内容干扰后来学习内容的保持或提取。', importance: '基础', difficulty: '进阶', frequency: '常考' },
  { term: '倒摄抑制', definition: '后来学习的内容干扰先前内容的保持或提取。', importance: '基础', difficulty: '进阶', frequency: '常考' },
  { term: '提取练习效应', definition: '主动回忆比单纯重复阅读更能增强长期保持。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '编码特异性', definition: '提取时线索与编码时情境越匹配，记忆表现通常越好。', importance: '重点', difficulty: '挑战', frequency: '常考' },
] }
