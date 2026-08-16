import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { BarChart3, BookOpen, Brain, CalendarCheck, ChevronRight, CircleHelp, ExternalLink, FilePlus2, FileText, Flame, FolderOpen, LayoutDashboard, Menu, RotateCcw, Settings, Star, Target } from '../lucide-react'
import { chapters, knowledgePoints, questions } from '../content'
import { formatChineseDate } from '../domain/date'
import { trackLabel } from '../domain/exam'
import { overallProgress } from '../domain/progress'
import { isDue } from '../domain/review'
import { streak } from '../domain/stats'
import { agentActionDraftDb } from '../indexedDb'
import { AgentTaskInbox } from './AgentTaskInbox'
import { AgentWorkspaceBanner } from './AgentWorkspaceBanner'
import type { StorageState } from '../types'

type NavItem = { to: string; label: string; icon: typeof Brain; end?: boolean; badge?: 'drafts' | 'mistakes' }
type NavGroup = { title: string; items: NavItem[]; primary?: boolean; defaultOpen?: boolean }

const navGroups: NavGroup[] = [
  { title: 'Agent', primary: true, items: [
    { to: '/', label: '现在学习', icon: LayoutDashboard, end: true },
    { to: '/agent', label: '学习 Agent', icon: Brain, badge: 'drafts' },
    { to: '/agent?mode=explore', label: 'Explore', icon: ExternalLink },
  ] },
  { title: '学习库', defaultOpen: true, items: [
    { to: '/knowledge', label: '知识库', icon: BookOpen },
    { to: '/explore', label: '探索卡片', icon: Brain },
    { to: '/recite', label: '背诵包', icon: BookOpen },
    { to: '/notes', label: '笔记', icon: FileText },
  ] },
  { title: '练习', items: [
    { to: '/practice', label: '题库练习', icon: CircleHelp },
    { to: '/mistakes', label: '错题教练', icon: RotateCcw, badge: 'mistakes' },
    { to: '/plan', label: '计划执行', icon: CalendarCheck },
  ] },
  { title: '整理', items: [
    { to: '/archive', label: '资料归档', icon: FolderOpen },
    { to: '/classify', label: '待归类', icon: FilePlus2 },
    { to: '/imports', label: '题库导入', icon: FilePlus2 },
    { to: '/subjects', label: '备考方案', icon: Target },
    { to: '/targets', label: '目标院校', icon: Star },
  ] },
  { title: '分析', items: [{ to: '/stats', label: '学习诊断', icon: BarChart3 }] },
]

const flatNavItems = navGroups.flatMap((group) => group.items)

export function Layout({ children, state, update, today, onOpenSettings }: { children: ReactNode; state: StorageState; update: (next: StorageState | ((current: StorageState) => StorageState)) => void; today: string; onOpenSettings: () => void }) {
  const [mobileNav, setMobileNav] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('psy-sidebar-collapsed') === 'true')
  const [draftCount, setDraftCount] = useState(0)
  const location = useLocation()
  const currentPath = `${location.pathname}${location.search}`
  const title = flatNavItems.find((item) => item.to.includes('?') ? item.to === currentPath : item.to === location.pathname)?.label ?? '学习 Agent'
  const exploreFocus = location.pathname === '/agent' && new URLSearchParams(location.search).get('mode') === 'explore'
  const dueCount = state.mistakes.filter((mistake) => isDue(mistake, today)).length
  const progress = overallProgress(state, chapters, knowledgePoints, questions)

  useEffect(() => {
    const refreshDraftCount = async () => {
      const drafts = await agentActionDraftDb.list()
      setDraftCount(drafts.filter((draft) => draft.status === 'draft').length)
    }
    void refreshDraftCount().catch(() => undefined)
    const listener = () => void refreshDraftCount().catch(() => undefined)
    window.addEventListener('agent-drafts-updated', listener)
    return () => window.removeEventListener('agent-drafts-updated', listener)
  }, [])

  useEffect(() => {
    localStorage.setItem('psy-sidebar-collapsed', sidebarCollapsed ? 'true' : 'false')
  }, [sidebarCollapsed])

  const candidate = state.settings?.candidateName || '林同学'
  const settingsLabel = state.settings ? `${trackLabel(state.settings.programType, state.settings.examCode, state.settings.customExamCode)} · 距考试 ${Math.max(0, Math.ceil((new Date(`${state.settings.examDate}T00:00:00`).getTime() - Date.now()) / 86_400_000))} 天` : '等待设置目标'
  const badgeValue = (badge?: NavItem['badge']) => badge === 'drafts' ? draftCount : badge === 'mistakes' ? dueCount : 0

  const renderItem = ({ to, label, icon: Icon, end, badge }: NavItem) => {
    const count = badgeValue(badge)
    const isAgentExplore = to === '/agent?mode=explore'
    const isLocalAgent = to === '/agent'
    const active = isAgentExplore ? currentPath === '/agent?mode=explore' : isLocalAgent ? location.pathname === '/agent' && currentPath !== '/agent?mode=explore' : end ? location.pathname === to : location.pathname === to
    return <NavLink key={to} to={to} end={end} title={sidebarCollapsed ? label : undefined} onClick={() => setMobileNav(false)} className={() => `nav-item ${active ? 'active' : ''}`}><Icon size={18} /><span>{label}</span>{count > 0 && <em>{count}</em>}</NavLink>
  }

  return <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}><aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}><div className="brand-row"><div className="brand"><span className="brand-mark"><Brain size={20} /></span><span>心研 Agent</span></div><button className="icon-btn sidebar-collapse-btn" onClick={() => setSidebarCollapsed((current) => !current)} aria-label={sidebarCollapsed ? '显示侧边栏' : '隐藏侧边栏'} title={sidebarCollapsed ? '显示侧边栏' : '隐藏侧边栏'}><ChevronRight size={17} /></button></div><div className="profile"><div className="avatar">{candidate.slice(0, 1)}</div><div><strong>{candidate}</strong><span>{settingsLabel}</span></div></div><nav className="nav-list agent-nav-list">{navGroups.map((group) => group.primary ? <div className="nav-group nav-group-primary" key={group.title}><p>{group.title}</p>{group.items.map(renderItem)}</div> : <details className="nav-group nav-group-fold" key={group.title} open={group.defaultOpen}><summary>{group.title}<span>{group.items.reduce((sum, item) => sum + badgeValue(item.badge), 0) || ''}</span></summary>{group.items.map(renderItem)}</details>)}</nav><div className="sidebar-footer"><div className="streak-mini"><Flame size={17} /><div><strong>{streak(state.checkIns, today)} 天</strong><span>连续学习</span></div></div><div className="mini-progress"><div className="mini-progress-head"><span>总进度</span><b>{progress}%</b></div><div className="progress-track"><i style={{ width: `${progress}%` }} /></div></div></div></aside>{mobileNav && <button className="scrim" aria-label="关闭导航" onClick={() => setMobileNav(false)} />}{exploreFocus && <button className="icon-btn explore-focus-menu" onClick={() => setMobileNav(true)} aria-label="打开菜单"><Menu size={20} /></button>}<main className={`main-content ${exploreFocus ? 'explore-focus-main' : ''}`}>{!exploreFocus && <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="打开菜单"><Menu size={20} /></button><div><p className="eyebrow">心理学考研 · Agent OS</p><h1>{title}</h1></div><div className="topbar-actions"><div className="date-chip"><CalendarCheck size={16} /><span>{formatChineseDate(today)}</span></div><button className="icon-btn settings-button" onClick={onOpenSettings} aria-label="打开设置"><Settings size={18} /></button><div className="avatar avatar-small">{candidate.slice(0, 1)}</div></div></header>}<div className={exploreFocus ? 'explore-focus-container' : 'page-container'}>{!exploreFocus && <AgentWorkspaceBanner />}{children}</div>{!exploreFocus && <AgentTaskInbox state={state} update={update} today={today} />}</main></div>
}