import type { ChapterContent } from './builder'

export const introContent: ChapterContent = { chapterId: 'intro', facts: [
  { term: '实验法', definition: '通过操纵自变量、控制无关变量并观察因变量变化来检验因果关系。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '相关研究', definition: '考察两个或多个变量共同变化的方向和程度，但不能单独证明因果。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '信度', definition: '测量结果的一致性、稳定性和可靠程度。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '效度', definition: '测量工具实际测到其预期心理特质的程度。', importance: '重点', difficulty: '基础', frequency: '高频' },
  { term: '操作性定义', definition: '用可观察、可测量的具体程序说明抽象变量的含义。', importance: '重点', difficulty: '进阶', frequency: '常考' },
  { term: '随机分配', definition: '以随机方式把被试分入不同实验条件，用于平衡个体差异。', importance: '重点', difficulty: '进阶', frequency: '常考' },
  { term: '双盲法', definition: '被试和直接接触被试的研究人员都不知道条件分配，以减少期待效应。', importance: '基础', difficulty: '进阶', frequency: '常考' },
  { term: '横断研究', definition: '在同一时间比较不同年龄或群体，速度快但可能混入群体差异。', importance: '基础', difficulty: '基础', frequency: '常考' },
  { term: '纵向研究', definition: '对同一批个体进行长期追踪，能够描述发展变化但耗时且有流失。', importance: '基础', difficulty: '基础', frequency: '常考' },
  { term: '伦理知情同意', definition: '研究前向参与者说明重要信息，使其自主决定是否参加。', importance: '基础', difficulty: '基础', frequency: '了解' },
] }
