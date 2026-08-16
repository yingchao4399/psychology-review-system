import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from '../lucide-react'

interface Props { children: ReactNode }
interface State { error: Error | null }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application render error', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <main className="app-error-page"><section className="app-error-panel"><div className="app-error-icon"><AlertTriangle size={24} /></div><p className="eyebrow">本地数据读取异常</p><h1>页面暂时无法显示</h1><p>可能是浏览器本地资料库暂时不可用。刷新页面后重试；已有学习数据不会被自动删除。</p><button className="btn btn-primary" onClick={() => window.location.reload()}><RotateCcw size={16} />刷新页面</button></section></main>
  }
}
