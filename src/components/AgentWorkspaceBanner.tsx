import { Link, useLocation } from 'react-router-dom'
import { Brain, ChevronRight } from '../lucide-react'

const workspaceCopy: Record<string, { label: string; title: string; body: string; action: string; href: string }> = {
  '/knowledge': { label: '知识库工作区', title: '让 Agent 帮你把知识点变成可复习资产', body: '当前页适合解释术语、生成探索卡片、加入背诵包或安排到今日计划。', action: '开启知识探索', href: '/agent' },
  '/practice': { label: '练习工作区', title: '让 Agent 根据薄弱科目安排小测', body: '刷题结果会反哺错题、背诵和统计，不再是孤立练习。', action: '生成练习路线', href: '/agent' },
  '/mistakes': { label: '错题教练工作区', title: '让 Agent 先判断错因，再安排补救', body: '错题可以沉淀为复盘笔记、背诵项和下一次到期复习。', action: '复盘错题', href: '/agent' },
  '/notes': { label: '笔记整理工作区', title: '让 Agent 把笔记整理成大纲和背诵项', body: '文字、截图和资料引用都可以进入 Agent 草稿，再由你确认。', action: '整理笔记', href: '/agent' },
  '/archive': { label: '资料归档工作区', title: '让 Agent 帮资料归类并提取考点', body: '上传资料后先归档，再由 Agent 变成卡片、笔记或背诵材料。', action: '整理资料', href: '/agent' },
  '/recite': { label: '背诵训练工作区', title: '让 Agent 决定今天背哪一组', body: '背诵包会优先调度错题关联项、薄弱章节和近期收藏。', action: '生成背诵路线', href: '/agent' },
  '/plan': { label: '计划执行工作区', title: '让 Agent 把时间切成可完成的行动', body: '计划不只是列表，而是错题、背诵、探索和小测的日内调度。', action: '调整今日计划', href: '/agent' },
  '/stats': { label: '诊断报告工作区', title: '让 Agent 从数据里给出下一步策略', body: '统计页会成为周报、薄弱点诊断和复习策略生成入口。', action: '生成诊断', href: '/agent' },
  '/classify': { label: '归类工作区', title: '让 Agent 把资料送回正确科目体系', body: '待归类不是垃圾箱，是进入学习闭环前的收纳盘。', action: '处理待归类', href: '/agent' },
}

export function AgentWorkspaceBanner() {
  const { pathname } = useLocation()
  const copy = workspaceCopy[pathname]
  if (!copy) return null
  return <section className="agent-workspace-banner compact-agent-action">
    <div className="agent-workspace-icon"><Brain size={15} /></div>
    <div><p className="eyebrow">{copy.label}</p><h3>{copy.title}</h3></div>
    <p>{copy.body}</p>
    <Link to={copy.href} className="btn btn-secondary">{copy.action}<ChevronRight size={14} /></Link>
  </section>
}
