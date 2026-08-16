import { Link } from 'react-router-dom'
import { Check, ChevronRight, Clock3, Flame } from '../lucide-react'
import { completeTask, checkIn } from '../domain/actions'
import { daysUntil, formatChineseDate, lastSevenDays } from '../domain/date'
import { streak } from '../domain/stats'
import { taskHref } from '../domain/planner'
import type { StudyPageProps } from '../components/pageTypes'

export function Plan({ state, update, today }: StudyPageProps) {
  const plan = state.plans[today]
  const completed = plan?.tasks.filter((task) => task.completed).length ?? 0
  const total = plan?.tasks.length ?? 0
  const checked = state.checkIns.includes(today)
  const examDays = state.settings ? daysUntil(state.settings.examDate, today) : 0
  const slotLabels = { morning: '上午', afternoon: '下午', evening: '晚上' } as const
  const renderTask = (task: NonNullable<typeof plan>['tasks'][number]) => <div className={`plan-task ${task.completed ? 'done' : ''}`} key={task.id}><button className="task-check" onClick={() => update((current) => completeTask(current, today, task.id))} aria-label="标记完成">{task.completed && <Check size={14} />}</button><Link className="plan-task-main" to={taskHref(task)}><strong>{task.title}</strong><small>{{ learn: '知识学习', practice: '章节练习', review: '间隔复习', note: '复习笔记', explore: '探索复盘', recite: '背诵复盘' }[task.type]} · {task.minutes} 分钟{task.carriedFrom ? ' · 昨日顺延' : ''}</small></Link><ChevronRight size={16} /></div>

  return <div className="stack gap-lg"><section className="plan-banner"><div><span className="eyebrow">距考试还有 {examDays} 天</span><h2>今天的时间预算：{plan?.budgetMinutes ?? state.settings?.dailyMinutes ?? 0} 分钟</h2><p>每个时段独立分配，计划不会超过你的可用时间。</p></div><div className="week-progress"><strong>{completed}/{total}</strong><span>今日任务</span><div className="progress-track"><i style={{ width: `${total ? completed / total * 100 : 0}%` }} /></div></div></section><div className="plan-grid"><section className="panel"><div className="panel-heading"><div><p className="eyebrow">今日任务</p><h3>{formatChineseDate(today, true)}</h3></div><span className="tag tag-teal">{completed === total && total ? '全部完成' : '进行中'}</span></div><div className="slot-plan-grid">{(['morning', 'afternoon', 'evening'] as const).map((slot) => { const slotTasks = plan?.tasks.filter((task) => task.slot === slot) ?? []; const minutes = slotTasks.reduce((sum, task) => sum + task.minutes, 0); return <div className="slot-plan" key={slot}><div className="slot-plan-head"><strong>{slotLabels[slot]}</strong><span>{minutes} 分钟</span></div>{slotTasks.map(renderTask)}{!slotTasks.length && <small className="slot-empty">暂无安排</small>}</div> })}</div>{!total && <div className="empty-state compact"><Clock3 size={20} /><span>正在等待生成今日计划。</span></div>}</section><section className="panel checkin-panel"><div className="panel-heading"><div><p className="eyebrow">每日打卡</p><h3>完成行动后再记录坚持</h3></div><Flame size={20} className="coral-icon" /></div><div className="checkin-number"><strong>{streak(state.checkIns, today)}</strong><span>天连续学习</span></div><div className="calendar-strip">{lastSevenDays(today).map((date) => { const value = new Date(`${date}T00:00:00`); return <div className={`calendar-day ${state.checkIns.includes(date) ? 'checked' : ''} ${date === today ? 'today' : ''}`} key={date}><span>{['日', '一', '二', '三', '四', '五', '六'][value.getDay()]}</span><b>{value.getDate()}</b>{state.checkIns.includes(date) && <Check size={12} />}</div> })}</div><button className={`btn ${checked ? 'btn-subtle' : 'btn-primary'} btn-block`} disabled={!completed || checked} onClick={() => update((current) => checkIn(current, today))}>{checked ? <><Check size={16} />今日已打卡</> : <><Flame size={16} />{completed ? '完成今日打卡' : '至少完成一项任务'}</>}</button></section></div></div>
}
