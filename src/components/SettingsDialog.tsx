import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Download, Plus, RotateCcw, Trash2, Upload, X } from '../lucide-react'
import { addDays, localDate } from '../domain/date'
import { defaultExamCode } from '../domain/exam'
import { subjectImpact, subjectsForExam, subjectTemplates } from '../domain/subjects'
import { clearState, exportState, importState } from '../storage'
import { knowledgePoints, questions } from '../content'
import type { AvailabilitySlots, ExamCode, ProgramType, StorageState, StudySubject } from '../types'
import { ApiManager } from './ApiManager'

const ACADEMIC = '学硕' as ProgramType
const PROFESSIONAL = '专硕' as ProgramType

function coverageFor(subjects: StudySubject[], examCode: ExamCode) {
  const template = subjectTemplates.find((item) => item.examCode === examCode)
  if (!template) return 0
  const enabled = new Set(subjects.filter((subject) => subject.enabled).map((subject) => subject.id))
  return Math.round(template.subjectIds.filter((id) => enabled.has(id)).length / template.subjectIds.length * 100)
}

function sortedSubjects(subjects: StudySubject[]) {
  return [...subjects].sort((a, b) => a.order - b.order)
}

function SubjectManagerDialog({ state, examCode, subjects, onClose, onSave }: { state: StorageState; examCode: ExamCode; subjects: StudySubject[]; onClose: () => void; onSave: (nextExamCode: ExamCode, nextSubjects: StudySubject[]) => void }) {
  const [draftExamCode, setDraftExamCode] = useState<ExamCode>(examCode)
  const [draftSubjects, setDraftSubjects] = useState<StudySubject[]>(subjects)
  const enabledSubjects = draftSubjects.filter((subject) => subject.enabled).length
  const coverage = coverageFor(draftSubjects, draftExamCode)

  useEffect(() => {
    setDraftExamCode(examCode)
    setDraftSubjects(subjects)
  }, [examCode, subjects])

  const patchSubject = (id: string, patch: Partial<StudySubject>) => setDraftSubjects((current) => current.map((subject) => subject.id === id ? { ...subject, ...patch } : subject))
  const applyTemplate = (code: ExamCode) => {
    setDraftExamCode(code)
    setDraftSubjects(subjectsForExam(code))
  }
  const addSubject = () => {
    const now = Date.now()
    setDraftSubjects((current) => [...current, { id: `custom-subject-${now}`, name: '自定义科目', alias: '', description: '填写这个科目的复习范围。', examCodes: [draftExamCode], enabled: true, order: current.length + 1, color: '#4d8f82', estimatedMinutes: 300, isBuiltIn: false, sourceTemplateId: 'custom' }])
  }
  const removeSubject = (subject: StudySubject) => {
    const impact = subjectImpact(subject.id, { ...state, subjects: draftSubjects }, knowledgePoints, questions)
    if (subject.isBuiltIn) { patchSubject(subject.id, { enabled: false }); return }
    if (window.confirm(`删除“${subject.name}”吗？影响：${impact.knowledgePoints} 个知识点、${impact.questions} 道题、${impact.mistakes} 道错题。`)) setDraftSubjects((current) => current.filter((item) => item.id !== subject.id))
  }

  return <div className="modal-backdrop nested-backdrop" role="presentation">
    <section className="settings-dialog subject-manager-dialog" role="dialog" aria-modal="true" aria-labelledby="subject-manager-title">
      <div className="dialog-head sticky-dialog-head"><div><p className="eyebrow">下一级菜单</p><h2 id="subject-manager-title">科目管理</h2></div><button className="icon-btn" onClick={onClose} aria-label="关闭科目管理"><X size={19} /></button></div>
      <div className="subject-manager-summary">
        <span>考试方案 <strong>{draftExamCode === '312' ? '312 统考心理学' : draftExamCode === '347' ? '347 应用心理' : '自定义'}</strong></span>
        <span>启用科目 <strong>{enabledSubjects}</strong></span>
        <span>推荐覆盖 <strong>{coverage}%</strong></span>
      </div>
      <div className="subject-template-actions"><button className="btn btn-secondary" onClick={() => applyTemplate('312')}><RotateCcw size={14} />套用 312 推荐</button><button className="btn btn-secondary" onClick={() => applyTemplate('347')}><RotateCcw size={14} />套用 347 推荐</button><button className="btn btn-secondary" onClick={addSubject}><Plus size={14} />新增科目</button></div>
      <div className="subject-edit-list subject-edit-list-modal">{sortedSubjects(draftSubjects).map((subject) => <div className={`subject-edit-row ${subject.enabled ? '' : 'disabled'}`} key={subject.id}>
        <label><span>科目名称</span><input value={subject.name} onChange={(event) => patchSubject(subject.id, { name: event.target.value })} /></label>
        <label><span>描述</span><input value={subject.description} onChange={(event) => patchSubject(subject.id, { description: event.target.value })} /></label>
        <label><span>颜色</span><input type="color" value={subject.color} onChange={(event) => patchSubject(subject.id, { color: event.target.value })} /></label>
        <label><span>排序</span><input type="number" value={subject.order} onChange={(event) => patchSubject(subject.id, { order: Number(event.target.value) })} /></label>
        <label className="provider-default-check"><input type="checkbox" checked={subject.enabled} onChange={(event) => patchSubject(subject.id, { enabled: event.target.checked })} /><span>启用</span></label>
        <button className="icon-btn" onClick={() => removeSubject(subject)} aria-label={subject.isBuiltIn ? '停用科目' : '删除科目'}><Trash2 size={15} /></button>
      </div>)}</div>
      <div className="subject-manager-actions"><button className="btn btn-secondary" onClick={onClose}>取消</button><button className="btn btn-primary" onClick={() => onSave(draftExamCode, draftSubjects)}>保存科目方案</button></div>
    </section>
  </div>
}

export function SettingsDialog({ state, open, required, onClose, update }: { state: StorageState; open: boolean; required: boolean; onClose: () => void; update: (state: StorageState) => void }) {
  const [examDate, setExamDate] = useState(state.settings?.examDate ?? '')
  const [candidateName, setCandidateName] = useState(state.settings?.candidateName ?? '林同学')
  const [programType, setProgramType] = useState<ProgramType>(state.settings?.programType ?? ACADEMIC)
  const [examCode, setExamCode] = useState<ExamCode>(state.settings?.examCode ?? defaultExamCode(state.settings?.programType ?? ACADEMIC))
  const [customExamCode, setCustomExamCode] = useState(state.settings?.customExamCode ?? '')
  const [slots, setSlots] = useState<AvailabilitySlots>(state.settings?.slots ?? { morning: 30, afternoon: 30, evening: 30 })
  const [subjects, setSubjects] = useState<StudySubject[]>(state.subjects?.length ? state.subjects : subjectsForExam(state.settings?.examCode ?? '312'))
  const [subjectManagerOpen, setSubjectManagerOpen] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setExamDate(state.settings?.examDate ?? '')
    setCandidateName(state.settings?.candidateName ?? '林同学')
    setProgramType(state.settings?.programType ?? ACADEMIC)
    setExamCode(state.settings?.examCode ?? defaultExamCode(state.settings?.programType ?? ACADEMIC))
    setCustomExamCode(state.settings?.customExamCode ?? '')
    setSlots(state.settings?.slots ?? { morning: 30, afternoon: 30, evening: 30 })
    setSubjects(state.subjects?.length ? state.subjects : subjectsForExam(state.settings?.examCode ?? '312'))
    setSubjectManagerOpen(false)
    setError('')
  }, [open, state.settings, state.subjects])

  const subjectPlanId = `template-${examCode}-personal`
  const dailyMinutes = slots.morning + slots.afternoon + slots.evening
  const enabledSubjects = subjects.filter((subject) => subject.enabled).length
  const coverage = useMemo(() => coverageFor(subjects, examCode), [examCode, subjects])

  if (!open) return null

  const setSlot = (slot: keyof AvailabilitySlots, value: number) => setSlots((current) => ({ ...current, [slot]: Math.max(0, value || 0) }))
  const changeProgramType = (value: ProgramType) => {
    setProgramType(value)
    const nextExamCode = defaultExamCode(value)
    setExamCode(nextExamCode)
    setSubjects(subjectsForExam(nextExamCode))
  }
  const saveSubjects = (nextExamCode: ExamCode, nextSubjects: StudySubject[]) => {
    setExamCode(nextExamCode)
    setSubjects(nextSubjects)
    setSubjectManagerOpen(false)
  }

  const save = () => {
    if (!candidateName.trim()) { setError('请输入考生姓名'); return }
    if (!examDate || examDate <= localDate()) { setError('考试日期需要晚于今天'); return }
    if (examCode === 'custom' && !customExamCode.trim()) { setError('请输入自定义考试代码'); return }
    if ([slots.morning, slots.afternoon, slots.evening].some((minutes) => minutes < 0 || minutes > 960)) { setError('每个时间段需要在 0–960 分钟之间'); return }
    if (dailyMinutes <= 0 || dailyMinutes > 960) { setError('每日总时间需要在 1–960 分钟之间'); return }
    const today = localDate()
    const plans = { ...state.plans }
    delete plans[today]
    const subjectPlans = [
      ...state.subjectPlans.filter((plan) => plan.id !== subjectPlanId),
      { id: subjectPlanId, name: examCode === '312' ? '312 个人科目方案' : examCode === '347' ? '347 个人科目方案' : '自定义科目方案', examCode, subjectIds: subjects.filter((subject) => subject.enabled).map((subject) => subject.id), updatedAt: new Date().toISOString() },
    ]
    update({ ...state, subjects, subjectPlans, settings: { examDate, dailyMinutes, candidateName: candidateName.trim(), programType, examCode, customExamCode: examCode === 'custom' ? customExamCode.trim() : undefined, subjectPlanId, slots, updatedAt: new Date().toISOString() }, plans })
    setError('')
    onClose()
  }

  const download = () => {
    const blob = new Blob([exportState(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `心研计划备份-${localDate()}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const upload = async (file?: File) => {
    if (!file) return
    try {
      const imported = importState(await file.text())
      const summary = `备份包含 ${imported.answers.length} 条作答、${imported.mistakes.length} 道错题、${imported.subjects.length} 个科目。\n\n导入将覆盖当前学习状态，是否继续？`
      if (window.confirm(summary)) { update(imported); onClose() }
    } catch (reason) { setError(reason instanceof Error ? reason.message : '无法读取备份文件') }
  }
  const reset = () => { if (window.confirm('确定清空所有学习记录吗？建议先导出备份。')) update(clearState()) }

  return <div className="modal-backdrop" role="presentation">
    <section className="settings-dialog profile-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="dialog-head sticky-dialog-head"><div><p className="eyebrow">{required ? '首次设置' : '个人档案'}</p><h2 id="settings-title">{required ? '先告诉我你的备考节奏' : '调整档案、时间与 AI'}</h2></div>{!required && <button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={19} /></button>}</div>
      <p className="muted">每天最多安排 16 小时；学硕默认 312，专硕默认 347。科目管理已移到下一级菜单，设置页只保留最常用的档案与 AI 配置。</p>

      <div className="settings-form">
        <div className="form-grid"><label><span>考生姓名</span><input type="text" maxLength={20} value={candidateName} onChange={(event) => setCandidateName(event.target.value)} /></label><label><span>培养类型</span><select value={programType} onChange={(event) => changeProgramType(event.target.value as ProgramType)}><option value={ACADEMIC}>学硕</option><option value={PROFESSIONAL}>专硕</option></select></label></div>
        <div className="form-grid"><label><span>考试代码</span><select value={examCode} onChange={(event) => setExamCode(event.target.value as ExamCode)}><option value="312">312 统考心理学</option><option value="347">347 应用心理</option><option value="custom">自定义</option></select></label>{examCode === 'custom' && <label><span>自定义代码</span><input type="text" maxLength={20} value={customExamCode} onChange={(event) => setCustomExamCode(event.target.value)} /></label>}</div>
        <label><span>目标考试日期</span><input type="date" min={addDays(localDate(), 1)} value={examDate} onChange={(event) => setExamDate(event.target.value)} /></label>
        <div className="slot-settings"><div className="slot-settings-head"><span>每日可用时间</span><strong>合计 {Math.floor(dailyMinutes / 60)} 小时 {dailyMinutes % 60} 分钟</strong></div><div className="slot-inputs">{([['morning', '上午'], ['afternoon', '下午'], ['evening', '晚上']] as const).map(([key, label]) => <label key={key}><span>{label}</span><div><input type="number" min="0" max="960" step="15" value={slots[key]} onChange={(event) => setSlot(key, Number(event.target.value))} /><em>分钟</em></div></label>)}</div></div>
      </div>

      <div className="subject-settings subject-summary-card">
        <div><p className="eyebrow">考试科目方案</p><h3>{enabledSubjects} 个启用科目 · 推荐覆盖 {coverage}%</h3><p className="muted">当前方案：{examCode === '312' ? '312 统考心理学' : examCode === '347' ? '347 应用心理' : customExamCode || '自定义'}。科目增删、排序和模板套用放到下一级菜单处理。</p></div>
        <button className="btn btn-secondary" onClick={() => setSubjectManagerOpen(true)}><Plus size={14} />管理科目</button>
      </div>

      {error && <div className="form-error"><AlertTriangle size={15} />{error}</div>}
      <button className="btn btn-primary btn-block" onClick={save}>保存并生成计划</button>
      {!required && <>
        <ApiManager />
        <div className="data-tools"><h3>数据管理</h3><div className="data-tool-grid"><button className="btn btn-secondary" onClick={download}><Download size={15} />导出备份</button><label className="btn btn-secondary upload-btn"><Upload size={15} />导入备份<input type="file" accept="application/json,.json" onChange={(event) => upload(event.target.files?.[0])} /></label><button className="btn btn-danger" onClick={reset}><Trash2 size={15} />清空数据</button></div></div>
      </>}
    </section>
    {subjectManagerOpen && <SubjectManagerDialog state={state} examCode={examCode} subjects={subjects} onClose={() => setSubjectManagerOpen(false)} onSave={saveSubjects} />}
  </div>
}