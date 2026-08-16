import type { ChapterContent } from './builder'

export const thinkingContent: ChapterContent = { chapterId: 'thinking', facts: [
  { term: '概念', definition: '对具有共同属性的一类事物进行抽象概括的心理表征。', importance: '基础', difficulty: '基础', frequency: '常考' },
  { term: '原型', definition: '某一类别中最典型、最具代表性的心理样例。', importance: '重点', difficulty: '基础', frequency: '常考' },
  { term: '算法策略', definition: '按照明确规则逐步尝试，能够保证在条件允许时找到答案。', importance: '基础', difficulty: '基础', frequency: '常考' },
  { term: '启发式策略', definition: '利用经验捷径快速判断，效率高但不保证正确。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '思维定势', definition: '倾向沿用过去有效的固定方式处理新问题。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '功能固着', definition: '只按照物体惯常用途理解其功能，妨碍发现新用途。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '确认偏误', definition: '倾向搜集和解释支持既有信念的信息而忽视反例。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '可得性启发', definition: '依据某类事件被轻易想起的程度估计其概率。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '代表性启发', definition: '根据对象与典型形象的相似程度判断其类别或概率。', importance: '重点', difficulty: '进阶', frequency: '高频' },
  { term: '语言相对论', definition: '语言结构和词汇可能影响使用者的认知分类与经验方式。', importance: '拓展', difficulty: '挑战', frequency: '了解' },
] }
