import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, ChevronRight, Plus, Settings, Trash2, X } from '../lucide-react'
import type { AiProviderConfig, AiProviderType, ModelTaskAssignment, ModelTaskType } from '../types'

interface Preset { name: string; baseUrl: string; model: string; capabilities: string[] }
interface ProviderResponse { providers: AiProviderConfig[]; presets: Record<string, Preset> }
interface AssignmentResponse { tasks: ModelTaskType[]; assignments: ModelTaskAssignment[]; providers: AiProviderConfig[] }

type ProviderForm = { id: string; name: string; provider: AiProviderType; baseUrl: string; model: string; apiKey: string; isDefault: boolean }

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `请求失败：${response.status}`)
  return data as T
}

const emptyForm: ProviderForm = { id: '', name: '', provider: 'custom', baseUrl: '', model: '', apiKey: '', isDefault: false }
const taskLabels: Record<ModelTaskType, string> = {
  quickExplain: '快速解释',
  deepExplore: '深度探索',
  visionOcr: '视觉识别',
  mistakeAnalysis: '错题分析',
  questionGeneration: '题目生成',
  noteIntegration: '笔记整合',
}

function readableError(reason: unknown, fallback: string) {
  const message = reason instanceof Error ? reason.message : fallback
  if (/API 密钥|api key|key/i.test(message)) return 'API Key 缺失或格式不正确，请重新填写。'
  if (/地址|URL|url/i.test(message)) return 'API 地址不可用，请检查基础地址。'
  if (/fetch|network|Failed to fetch|ECONN|timeout/i.test(message)) return '网络或本机代理不可用，请确认后端服务已启动。'
  if (/模型|model/i.test(message)) return '模型测试失败，请检查模型名称是否可用。'
  return message || fallback
}


function SimpleZhipuConfig({ provider, preset, busy, onSave, onTest }: { provider?: AiProviderConfig; preset?: Preset; busy: string; onSave: (input: { apiKey: string; model: string }) => Promise<void>; onTest: () => Promise<void> }) {
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(preset?.model || provider?.model || 'glm-4.5v')
  const configured = Boolean(provider?.configured)

  useEffect(() => { setModel(provider?.model || preset?.model || 'glm-4.5v') }, [provider?.model, preset?.model])

  return <div className={`zhipu-config-card ${configured ? 'configured' : ''}`}>
    <div className="zhipu-config-top">
      <div>
        <p className="eyebrow">默认 AI 服务</p>
        <h4>智谱清言 / GLM</h4>
        <p>{configured ? '智谱清言已启用，Agent 会优先使用该模型。' : '填写智谱 API Key 后即可使用 Agent、笔记整理、错题分析和图片识别。'}</p>
      </div>
      <span className={`api-status ${configured ? 'configured' : ''}`}>{configured ? '已连接' : '未配置'}</span>
    </div>
    <div className="zhipu-compact-status">
      <span>当前模型 <strong>{model || 'glm-4.5v'}</strong></span>
      <span>密钥 <strong>{provider?.hasApiKey ? provider.keyMask : '未保存'}</strong></span>
    </div>
    <div className="zhipu-form-grid">
      <label><span>模型</span><input value={model} placeholder="glm-4.5v" onChange={(event) => setModel(event.target.value)} /></label>
      <label><span>API Key</span><input type="password" autoComplete="new-password" value={apiKey} placeholder={configured ? '留空保持当前密钥' : '粘贴智谱 API Key'} onChange={(event) => setApiKey(event.target.value)} /></label>
    </div>
    <div className="zhipu-actions">
      <button className="btn btn-primary" disabled={Boolean(busy)} onClick={() => void onSave({ apiKey, model })}>{busy === 'save-zhipu' ? '保存中…' : '保存智谱配置'}</button>
      <button className="btn btn-secondary" disabled={!configured || Boolean(busy)} onClick={() => void onTest()}>{busy === 'zhipu-test' ? '测试中…' : '测试连接'}</button>
    </div>
  </div>
}

function AdvancedModelSettings(props: {
  open: boolean
  setOpen: (open: boolean) => void
  providers: AiProviderConfig[]
  presets: Record<string, Preset>
  form: ProviderForm
  setForm: (updater: ProviderForm | ((current: ProviderForm) => ProviderForm)) => void
  tasks: ModelTaskType[]
  assignments: ModelTaskAssignment[]
  busy: string
  applyPreset: (provider: AiProviderType) => void
  edit: (provider: AiProviderConfig) => void
  remove: (provider: AiProviderConfig) => Promise<void>
  save: () => Promise<void>
  setDefault: (provider: AiProviderConfig) => Promise<void>
  test: (provider: AiProviderConfig, vision?: boolean) => Promise<void>
  copyTemplate: (provider: AiProviderConfig) => Promise<void>
  setTaskProvider: (task: ModelTaskType, providerId: string) => Promise<void>
  testTask: (task: ModelTaskType) => Promise<void>
}) {
  const { open, setOpen, providers, form, setForm, tasks, assignments, busy, applyPreset, edit, remove, save, setDefault, test, copyTemplate, setTaskProvider, testTask } = props
  const visibleTasks = tasks.length ? tasks : Object.keys(taskLabels) as ModelTaskType[]

  return <div className="advanced-api-panel">
    <button className="advanced-api-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
      <span><Settings size={14} />更多模型 / 高级任务分配</span>
      <ChevronRight className={open ? 'rotated' : ''} size={15} />
    </button>
    {open && <div className="advanced-api-content">
      {providers.length ? <div className="provider-list compact-list">{providers.map((provider) => <div className="provider-row provider-row-slim" key={provider.id}>
        <div className="provider-main"><strong>{provider.name}</strong><small>{provider.model} · {provider.hasApiKey ? `密钥 ${provider.keyMask}` : '未配置密钥'}</small></div>
        {provider.isDefault && <span className="tag tag-teal">默认</span>}
        <details className="provider-more"><summary>更多</summary><div>
          <button onClick={() => edit(provider)}><Settings size={13} />编辑</button>
          <button onClick={() => void test(provider)} disabled={Boolean(busy)}>{busy === `${provider.id}-text` ? '测试中' : '测试文本'}</button>
          <button onClick={() => void test(provider, true)} disabled={Boolean(busy)}>{busy === `${provider.id}-vision` ? '测试中' : '测试视觉'}</button>
          <button onClick={() => void copyTemplate(provider)}>复制模板</button>
          <button onClick={() => void remove(provider)} disabled={Boolean(busy) || provider.source === 'environment'}><Trash2 size={13} />删除</button>
        </div></details>
      </div>)}</div> : <div className="empty-state compact"><Settings size={18} /><span>高级模型列表为空，默认先配置智谱清言即可。</span></div>}

      <div className="task-assignment-panel">
        <div className="provider-form-head"><strong>任务默认模型</strong><span className="muted">未指定时自动回退默认模型。</span></div>
        <div className="task-assignment-grid">
          {visibleTasks.map((task) => {
            const current = assignments.find((item) => item.task === task)?.providerId || ''
            const provider = providers.find((item) => item.id === current)
            return <div className="task-assignment-row" key={task}>
              <label><span>{taskLabels[task] || task}</span><select value={current} onChange={(event) => void setTaskProvider(task, event.target.value)} disabled={!providers.length || Boolean(busy)}>
                <option value="">使用默认模型</option>
                {providers.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.model}</option>)}
              </select></label>
              <small>{provider ? `${provider.capabilities.join('/')} · ${provider.configured ? '已配置' : '未配置密钥'}` : '将自动回退到默认模型'}</small>
              <button className="btn btn-secondary provider-mini-btn" onClick={() => void testTask(task)} disabled={Boolean(busy)}>{busy === `task-${task}` ? '测试中' : '测试'}</button>
            </div>
          })}
        </div>
      </div>

      <details className="provider-form-shell" open={Boolean(form.id)}>
        <summary>{form.id ? '正在编辑高级模型' : '添加高级模型'}</summary>
        <div className="provider-form">
        <div className="provider-form-head"><strong>{form.id ? '编辑高级模型' : '添加高级模型'}</strong>{form.id && <button className="icon-btn" onClick={() => setForm(emptyForm)} aria-label="取消编辑"><X size={14} /></button>}</div>
        <div className="form-grid"><label><span>供应商</span><select value={form.provider} onChange={(event) => applyPreset(event.target.value as AiProviderType)}><option value="kimi">Kimi K3</option><option value="zhipu">智谱 GLM</option><option value="qwen">通义千问</option><option value="openai">GPT / OpenAI</option><option value="custom">自定义</option></select></label><label><span>显示名称</span><input value={form.name} placeholder="例如：备用模型" onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label></div>
        <label><span>API 基础地址</span><input type="url" value={form.baseUrl} placeholder="https://api.example.com/v1" onChange={(event) => setForm((current) => ({ ...current, baseUrl: event.target.value }))} /></label>
        <div className="form-grid"><label><span>模型名称</span><input value={form.model} placeholder="例如：gpt-4.1-mini" onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))} /></label><label><span>API 密钥</span><input type="password" autoComplete="new-password" value={form.apiKey} placeholder="首次填写必需，编辑时留空保持原密钥" onChange={(event) => setForm((current) => ({ ...current, apiKey: event.target.value }))} /></label></div>
        <label className="provider-default-check"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm((current) => ({ ...current, isDefault: event.target.checked }))} /><span>设为默认模型</span></label>
        <div className="api-actions"><button className="btn btn-primary" onClick={() => void save()} disabled={Boolean(busy)}>{busy === 'save' ? '保存中…' : <><Plus size={14} />保存模型</>}</button>{form.id && <button className="btn btn-secondary" onClick={() => void setDefault(providers.find((item) => item.id === form.id)!)} disabled={Boolean(busy)}>设为默认</button>}</div>
        </div>
      </details>
    </div>}
  </div>
}

export function ApiManager() {
  const [providers, setProviders] = useState<AiProviderConfig[]>([])
  const [presets, setPresets] = useState<Record<string, Preset>>({})
  const [form, setForm] = useState<ProviderForm>(emptyForm)
  const [tasks, setTasks] = useState<ModelTaskType[]>([])
  const [assignments, setAssignments] = useState<ModelTaskAssignment[]>([])
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const zhipuPreset = presets.zhipu
  const zhipuProvider = useMemo(() => providers.find((provider) => provider.provider === 'zhipu') || providers.find((provider) => provider.isDefault && provider.name.includes('智谱')), [providers])
  const configured = providers.some((provider) => provider.configured)

  const load = async () => {
    setError('')
    try {
      const [data, assignmentData] = await Promise.all([
        apiRequest<ProviderResponse>('/api/providers'),
        apiRequest<AssignmentResponse>('/api/model-assignments').catch(() => ({ tasks: Object.keys(taskLabels) as ModelTaskType[], assignments: [], providers: [] })),
      ])
      setProviders(data.providers)
      setPresets(data.presets)
      setTasks(assignmentData.tasks?.length ? assignmentData.tasks : Object.keys(taskLabels) as ModelTaskType[])
      setAssignments(assignmentData.assignments || [])
    } catch (reason) {
      setError(readableError(reason, '无法读取 API 配置'))
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  const saveProvider = async (payload: ProviderForm, busyKey: string, successMessage: string) => {
    setBusy(busyKey); setError(''); setMessage('')
    try {
      const data = await apiRequest<ProviderResponse>('/api/providers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      setProviders(data.providers)
      setMessage(successMessage)
      return data.providers
    } catch (reason) {
      setError(readableError(reason, '保存失败'))
      return null
    } finally { setBusy('') }
  }

  const saveZhipu = async ({ apiKey, model }: { apiKey: string; model: string }) => {
    const preset = zhipuPreset || { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.5v', capabilities: ['text', 'vision', 'json'] }
    await saveProvider({ id: zhipuProvider?.id || '', name: '智谱清言 / GLM', provider: 'zhipu', baseUrl: preset.baseUrl, model: model.trim() || preset.model, apiKey, isDefault: true }, 'save-zhipu', '智谱清言配置已保存。')
  }

  const applyPreset = (provider: AiProviderType) => {
    const preset = presets[provider]
    setForm((current) => ({ ...current, provider, name: preset?.name || current.name, baseUrl: preset?.baseUrl || current.baseUrl, model: preset?.model || current.model }))
  }

  const save = async () => {
    const data = await saveProvider(form, 'save', '模型配置已保存。')
    if (data) setForm(emptyForm)
  }

  const edit = (provider: AiProviderConfig) => {
    setAdvancedOpen(true)
    setForm({ id: provider.id, name: provider.name, provider: provider.provider, baseUrl: provider.baseUrl, model: provider.model, apiKey: '', isDefault: provider.isDefault })
  }

  const remove = async (provider: AiProviderConfig) => {
    if (!window.confirm(`删除“${provider.name}”配置吗？`)) return
    setBusy(provider.id); setError(''); setMessage('')
    try {
      const data = await apiRequest<ProviderResponse>(`/api/providers/${encodeURIComponent(provider.id)}`, { method: 'DELETE' })
      setProviders(data.providers)
      if (form.id === provider.id) setForm(emptyForm)
      setMessage('模型配置已删除。')
    } catch (reason) { setError(readableError(reason, '删除失败')) } finally { setBusy('') }
  }

  const setDefault = async (provider: AiProviderConfig) => {
    setBusy(provider.id); setError(''); setMessage('')
    try {
      const data = await apiRequest<ProviderResponse>(`/api/providers/${encodeURIComponent(provider.id)}/default`, { method: 'POST' })
      setProviders(data.providers)
      setMessage(`已切换默认模型：${provider.name}`)
    } catch (reason) { setError(readableError(reason, '切换失败')) } finally { setBusy('') }
  }

  const test = async (provider: AiProviderConfig, vision = false) => {
    setBusy(`${provider.id}-${vision ? 'vision' : 'text'}`); setError(''); setMessage('')
    try {
      const data = await apiRequest<{ message: string }>(`/api/providers/${encodeURIComponent(provider.id)}/${vision ? 'test-vision' : 'test'}`, { method: 'POST' })
      setMessage(data.message)
    } catch (reason) { setError(readableError(reason, vision ? '视觉能力测试失败' : '连接测试失败')) } finally { setBusy('') }
  }

  const testZhipu = async () => {
    if (!zhipuProvider) { setError('请先保存智谱 API Key。'); return }
    setBusy('zhipu-test'); setError(''); setMessage('')
    try {
      const data = await apiRequest<{ message: string }>(`/api/providers/${encodeURIComponent(zhipuProvider.id)}/test`, { method: 'POST' })
      setMessage(data.message || '智谱清言连接正常。')
    } catch (reason) { setError(readableError(reason, '智谱连接测试失败')) } finally { setBusy('') }
  }

  const setTaskProvider = async (task: ModelTaskType, providerId: string) => {
    const next = assignments.filter((item) => item.task !== task)
    if (providerId) next.push({ task, providerId, updatedAt: new Date().toISOString() })
    setAssignments(next)
    setBusy(`assign-${task}`); setError(''); setMessage('')
    try {
      const data = await apiRequest<{ assignments: ModelTaskAssignment[] }>('/api/model-assignments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignments: next }) })
      setAssignments(data.assignments)
      setMessage('任务模型分配已保存。')
    } catch (reason) { setError(readableError(reason, '任务模型保存失败')) } finally { setBusy('') }
  }

  const testTask = async (task: ModelTaskType) => {
    setBusy(`task-${task}`); setError(''); setMessage('')
    try {
      const data = await apiRequest<{ message: string }>('/api/model-assignments/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task }) })
      setMessage(data.message)
    } catch (reason) { setError(readableError(reason, '任务模型测试失败')) } finally { setBusy('') }
  }

  const copyTemplate = async (provider: AiProviderConfig) => {
    const text = JSON.stringify({ provider: provider.provider, name: provider.name, baseUrl: provider.baseUrl, model: provider.model, capabilities: provider.capabilities }, null, 2)
    await navigator.clipboard?.writeText(text).catch(() => undefined)
    setMessage('配置模板已复制。')
  }

  return <div className="api-manager api-manager-simple">
    <div className="api-manager-head simple-head"><div><h3>AI 能力配置</h3><p>默认使用智谱清言；密钥只进入本机代理，不进入浏览器学习数据。</p></div><span className={`api-status ${configured ? 'configured' : ''}`}>{loading ? '检查中' : configured ? '已配置' : '未配置'}</span></div>
    <SimpleZhipuConfig provider={zhipuProvider} preset={zhipuPreset} busy={busy} onSave={saveZhipu} onTest={testZhipu} />
    <AdvancedModelSettings open={advancedOpen} setOpen={setAdvancedOpen} providers={providers} presets={presets} form={form} setForm={setForm} tasks={tasks} assignments={assignments} busy={busy} applyPreset={applyPreset} edit={edit} remove={remove} save={save} setDefault={setDefault} test={test} copyTemplate={copyTemplate} setTaskProvider={setTaskProvider} testTask={testTask} />
    <p className="api-privacy"><Settings size={13} />浏览器只显示模型名称和密钥脱敏状态；API Key 保存在 .local 本机配置中，不进入 JSON 学习备份。</p>
    {error && <div className="api-feedback error"><AlertTriangle size={14} />{error}</div>}
    {message && <div className="api-feedback success"><Check size={14} />{message}</div>}
  </div>
}
