import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { StudyLibraryProvider } from './hooks/useLibrary'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppErrorBoundary>
        <StudyLibraryProvider>
          <App />
        </StudyLibraryProvider>
      </AppErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)

