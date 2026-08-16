import { lazy, Suspense, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { SettingsDialog } from './components/SettingsDialog'
import { chapters, knowledgePoints, questions } from './content'
import { localDate } from './domain/date'
import { generatePlan } from './domain/planner'
import { useStudyStore } from './hooks/useStudyStore'
const Dashboard = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })))
const Knowledge = lazy(() => import('./pages/Knowledge').then((module) => ({ default: module.Knowledge })))
const Mistakes = lazy(() => import('./pages/Mistakes').then((module) => ({ default: module.Mistakes })))
const Plan = lazy(() => import('./pages/Plan').then((module) => ({ default: module.Plan })))
const Practice = lazy(() => import('./pages/Practice').then((module) => ({ default: module.Practice })))
const StatsPage = lazy(() => import('./pages/StatsPage').then((module) => ({ default: module.StatsPage })))
const Targets = lazy(() => import('./pages/Targets').then((module) => ({ default: module.Targets })))
const Archive = lazy(() => import('./pages/Archive').then((module) => ({ default: module.Archive })))
const QuestionImport = lazy(() => import('./pages/QuestionImport').then((module) => ({ default: module.QuestionImport })))
const Notes = lazy(() => import('./pages/Notes').then((module) => ({ default: module.Notes })))
const Explore = lazy(() => import('./pages/Explore').then((module) => ({ default: module.Explore })))
const Recite = lazy(() => import('./pages/Recite').then((module) => ({ default: module.Recite })))
const Classify = lazy(() => import('./pages/Classify').then((module) => ({ default: module.Classify })))
const Subjects = lazy(() => import('./pages/Subjects').then((module) => ({ default: module.Subjects })))
const LearningAgent = lazy(() => import('./pages/LearningAgent').then((module) => ({ default: module.LearningAgent })))

function App() {
  const { state, update } = useStudyStore()
  const location = useLocation()
  const [today, setToday] = useState(localDate())
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDate()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!state.settings || state.plans[today]) return
    update((current) => ({ ...current, plans: { ...current.plans, [today]: generatePlan(current, today, chapters, knowledgePoints, questions) } }))
  }, [state.settings, state.plans, today])
  useEffect(() => {
    if (location.pathname === '/settings') setSettingsOpen(true)
  }, [location.pathname])

  const pageProps = { state, update, today }

  const setupFreeRoutes = ['/agent', '/archive', '/imports', '/notes', '/explore', '/recite', '/classify', '/subjects', '/settings']
  const setupRequired = !state.settings && !setupFreeRoutes.includes(location.pathname)
  return <><Layout state={state} update={update} today={today} onOpenSettings={() => setSettingsOpen(true)}><Suspense fallback={<div className="page-loading">正在打开工作区…</div>}><Routes><Route path="/" element={<Dashboard {...pageProps} />} /><Route path="/agent" element={<LearningAgent {...pageProps} />} /><Route path="/knowledge" element={<Knowledge {...pageProps} />} /><Route path="/practice" element={<Practice {...pageProps} />} /><Route path="/mistakes" element={<Mistakes {...pageProps} />} /><Route path="/plan" element={<Plan {...pageProps} />} /><Route path="/stats" element={<StatsPage {...pageProps} />} /><Route path="/notes" element={<Notes {...pageProps} />} /><Route path="/explore" element={<Explore {...pageProps} />} /><Route path="/recite" element={<Recite {...pageProps} />} /><Route path="/subjects" element={<Subjects {...pageProps} />} /><Route path="/classify" element={<Classify {...pageProps} />} /><Route path="/targets" element={<Targets {...pageProps} />} /><Route path="/archive" element={<Archive {...pageProps} />} /><Route path="/imports" element={<QuestionImport {...pageProps} />} /><Route path="*" element={<Dashboard {...pageProps} />} /></Routes></Suspense></Layout><SettingsDialog state={state} open={setupRequired || settingsOpen} required={setupRequired} onClose={() => setSettingsOpen(false)} update={update} /></>
}

export default App
