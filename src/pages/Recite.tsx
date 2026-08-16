import { useEffect, useState } from 'react'
import { BookOpen, Check, Clock3, FileText, RotateCcw, Star, Trash2 } from '../lucide-react'
import { addActivity, completeMatchingTask } from '../domain/actions'
import { defaultRecitePack, markReciteReviewed, reciteModeContent, reciteStats, DEFAULT_RECITE_PACK_ID } from '../domain/recite'
import { activeSubjects, subjectForChapter } from '../domain/subjects'
import { reciteItemDb, recitePackDb } from '../indexedDb'
import type { ReciteItem, ReciteMode, RecitePack } from '../types'
import type { StudyPageProps } from '../components/pageTypes'

const modeLabels: Record<ReciteMode, string> = {
  quick3: '3 分钟速背',
  review10: '10 分钟复盘',
  trap: '选择题陷阱版',
  essay: '简答题模板版',
}

const statusLabels: Record<ReciteItem['status'], string> = {
  new: '未背',
  reviewing: '复习中',
  mastered: '已掌握',
}

export function Recite({ state, update, today }: StudyPageProps) {
  const [packs, setPacks] = useState<RecitePack[]>([])
  const [items, setItems] = useState<ReciteItem[]>([])
  const [mode, setMode] = useState<ReciteMode>('quick3')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [selectedId, setSelectedId] = useState('')
  const [message, setMessage] = useState('')
  const subjects = activeSubjects(state)
  const visibleItems = items.filter((item) => subjectFilter === 'all' || (item.subjectId ?? subjectForChapter(item.chapterId)) === subjectFilter)
  const stats = reciteStats(visibleItems)
  const selected = visibleItems.find((item) => item.id === selectedId) ?? visibleItems[0]

  const refresh = async () => {
    let nextPacks = await recitePackDb.list()
    if (!nextPacks.length) {
      const pack = defaultRecitePack(state.settings?.examCode ?? '312')
      await recitePackDb.put(pack)
      nextPacks = [pack]
    }
    const nextItems = (await reciteItemDb.list()).sort((a, b) => a.status.localeCompare(b.status) || b.updatedAt.localeCompare(a.updatedAt))
    setPacks(nextPacks)
    setItems(nextItems)
    if (!selectedId && nextItems[0]) setSelectedId(nextItems[0].id)
  }

  useEffect(() => { void refresh() }, [])

  const review = async (mastered = false) => {
    if (!selected) return
    const next = markReciteReviewed(selected, mastered)
    await reciteItemDb.put(next)
    setItems((current) => current.map((item) => item.id === next.id ? next : item))
    update((current) => addActivity(completeMatchingTask(current, today, 'recite', 'daily-pack'), { date: today, type: 'recite', minutes: mode === 'quick3' ? 3 : 10, subjectId: next.subjectId ?? subjectForChapter(next.chapterId), chapterId: next.chapterId, reciteItemId: next.id }))
    setMessage(mastered ? '已标记掌握，并记录一次背诵。' : '已记录一次复习。')
  }

  const remove = async (item: ReciteItem) => {
    if (!window.confirm(`移除背诵项“${item.title}”吗？`)) return
    await reciteItemDb.delete(item.id)
    await refresh()
  }

  const packName = packs.find((pack) => pack.id === DEFAULT_RECITE_PACK_ID)?.name ?? '考前背诵包'

  return <div className="stack gap-lg recite-page">
    <section className="section-intro">
      <div>
        <p className="eyebrow">背诵包 · 复习闭环</p>
        <h2>把探索卡片、术语和错题变成考前可背材料。</h2>
        <p className="muted">先收藏，再按 3 分钟速背、10 分钟复盘、陷阱题和简答题模板反复加工。</p>
      </div>
      <div className="intro-count"><strong>{stats.total}</strong><span>个背诵项</span></div>
    </section>

    {message && <div className="api-feedback success"><Check size={14} />{message}</div>}

    <section className="metric-grid">
      <div className="metric-card"><div className="metric-icon teal"><BookOpen /></div><span className="metric-label">背诵包</span><strong className="metric-value">{packName}</strong><span className="metric-trend">默认收藏位置</span></div>
      <div className="metric-card"><div className="metric-icon blue"><RotateCcw /></div><span className="metric-label">复习次数</span><strong className="metric-value">{stats.reviews}</strong><span className="metric-trend">所有背诵活动</span></div>
      <div className="metric-card"><div className="metric-icon amber"><Star /></div><span className="metric-label">掌握率</span><strong className="metric-value">{stats.masteryRate}%</strong><span className="metric-trend">{stats.mastered}/{stats.total} 已掌握</span></div>
      <div className="metric-card"><div className="metric-icon coral"><Clock3 /></div><span className="metric-label">复习中</span><strong className="metric-value">{stats.reviewing}</strong><span className="metric-trend">建议今日复盘</span></div>
    </section>

    <section className="panel recite-mode-tabs">
      <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">全部科目</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
      {(Object.keys(modeLabels) as ReciteMode[]).map((item) => <button key={item} className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>{modeLabels[item]}</button>)}
    </section>

    <div className="recite-layout">
      <section className="panel recite-list">
        <div className="recite-pack-head"><h3>{packName}</h3><span className="tag tag-soft">{visibleItems.length} 项</span></div>
        <div className="recite-item-list">
          {visibleItems.length ? visibleItems.map((item) => <button key={item.id} className={`recite-item-row ${selected?.id === item.id ? 'selected' : ''}`} onClick={() => setSelectedId(item.id)}>
            <FileText size={16} />
            <span><strong>{item.title}</strong><small>{subjects.find((subject) => subject.id === (item.subjectId ?? subjectForChapter(item.chapterId)))?.name ?? '待归类'} · {statusLabels[item.status]} · {item.reviewCount} 次</small></span>
          </button>) : <div className="empty-state"><BookOpen size={24} /><span>还没有背诵项。可以从探索卡片或术语解释加入。</span></div>}
        </div>
      </section>

      <section className="panel recite-card">
        {selected ? <>
          <div className="panel-heading">
            <div><p className="eyebrow">{modeLabels[mode]} · {statusLabels[selected.status]}</p><h3>{selected.title}</h3></div>
            <button className="icon-btn" onClick={() => void remove(selected)} aria-label="移除背诵项"><Trash2 size={15} /></button>
          </div>
          <pre className="recite-content">{reciteModeContent(selected, mode)}</pre>
          <div className="recite-actions">
            <button className="btn btn-secondary" onClick={() => void review(false)}><RotateCcw size={15} />本次已复习</button>
            <button className="btn btn-primary" onClick={() => void review(true)}><Check size={15} />标记已掌握</button>
          </div>
        </> : <div className="empty-state"><Star size={24} /><span>选择一个背诵项开始。</span></div>}
      </section>
    </div>
  </div>
}
