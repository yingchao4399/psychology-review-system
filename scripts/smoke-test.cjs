const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const node = process.execPath
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const serverFile = path.join(root, 'server', 'index.mjs')
const children = []
let frontendPort = ''
let apiPort = ''
let appUrl = ''
let apiUrl = ''

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? String(address.port) : ''
      server.close(() => resolve(port))
    })
  })
}

function get(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume()
      resolve(res.statusCode && res.statusCode >= 200 && res.statusCode < 300 ? res.statusCode : 0)
    })
    req.on('error', () => resolve(0))
    req.setTimeout(1500, () => { req.destroy(); resolve(0) })
  })
}

async function waitFor(url, timeout = 25_000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await get(url)) return true
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  return false
}

async function waitForPageValue(page, evaluator, timeout = 8_000) {
  const startedAt = Date.now()
  let lastError
  while (Date.now() - startedAt < timeout) {
    try {
      const value = await page.evaluate(evaluator)
      if (value) return value
    } catch (error) {
      lastError = error
    }
    await page.waitForTimeout(120)
  }
  throw lastError || new Error(`Timed out waiting for browser state after ${timeout}ms`)
}

async function ensureServices() {
  frontendPort = process.env.SMOKE_FRONTEND_PORT || await freePort()
  apiPort = process.env.SMOKE_API_PORT || await freePort()
  appUrl = `http://127.0.0.1:${frontendPort}`
  apiUrl = `http://127.0.0.1:${apiPort}`
  children.push(spawn(node, [serverFile], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: apiPort } }))
  if (!(await waitFor(`${apiUrl}/api/health`))) throw new Error(`API server did not start on ${apiUrl}`)
  children.push(spawn(node, [viteBin, '--host', '127.0.0.1', '--port', frontendPort, '--strictPort'], {
    cwd: root,
    stdio: 'ignore',
    env: { ...process.env, API_PROXY_TARGET: apiUrl },
  }))
  if (!(await waitFor(`${appUrl}/`))) throw new Error(`Frontend server did not start on ${appUrl}`)
}

async function seedMinimalState(page) {
  await page.goto(`${appUrl}/`)
  await page.evaluate(() => {
    const now = new Date().toISOString()
    localStorage.setItem('psychology-review-state-v5', JSON.stringify({
      schemaVersion: 5,
      settings: { examDate: '2027-12-20', dailyMinutes: 90, candidateName: '烟测同学', programType: '学硕', examCode: '312', slots: { morning: 30, afternoon: 30, evening: 30 }, updatedAt: now },
      subjects: [], subjectPlans: [], institutions: [], plans: {}, knowledgeProgress: {}, answers: [], mistakes: [], activities: [], checkIns: [],
    }))
    localStorage.setItem('psychology-explore-capture-consent', '1')
  })
}
async function clearBrowserData(page) {
  await page.goto(`${appUrl}/`)
  await page.evaluate(async () => {
    localStorage.clear()
    const now = new Date().toISOString()
    localStorage.setItem('psychology-review-state-v5', JSON.stringify({
      schemaVersion: 5,
      settings: { examDate: '2027-12-20', dailyMinutes: 90, candidateName: '烟测同学', programType: '学硕', examCode: '312', slots: { morning: 30, afternoon: 30, evening: 30 }, updatedAt: now },
      subjects: [], subjectPlans: [], institutions: [], plans: {}, knowledgeProgress: {}, answers: [], mistakes: [], activities: [], checkIns: [],
    }))
    localStorage.setItem('psychology-explore-capture-consent', '1')
    const databases = await indexedDB.databases?.() ?? []
    await Promise.all(databases.map((db) => db.name && new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(db.name)
      request.onsuccess = request.onerror = request.onblocked = () => resolve(null)
    })))
  })
}

async function checkPage(page, route, expected) {
  const errors = []
  const failed = []
  page.removeAllListeners()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().startsWith(appUrl)) failed.push(`${response.status()} ${response.url()}`)
  })
  await page.goto(`${appUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
  await page.waitForTimeout(900)
  const body = await page.locator('body').innerText({ timeout: 5_000 }).catch(() => '')
  if (body.length < 20) throw new Error(`${route} rendered empty body`)
  if (errors.length) throw new Error(`${route} page errors: ${errors.join('; ')}`)
  if (failed.length) throw new Error(`${route} failed resources: ${failed.join('; ')}`)
  if (expected) await page.waitForSelector(expected, { timeout: 5_000 })
  return true
}

async function run() {
  await ensureServices()
  const health = await fetch(`${apiUrl}/api/health`).then((response) => response.json())
  const browser = await chromium.launch({ headless: true })
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  await clearBrowserData(desktop)

  const routes = [
    ['/', '.agent-inbox-toggle'],
    ['/agent', '.learning-agent-input'],
    ['/knowledge', '.knowledge-layout, .subject-knowledge-layout'],
    ['/notes', '.notes-shell'],
    ['/mistakes', '.mistake-page'],
    ['/archive', '.archive-toolbar'],
    ['/subjects', '.subject-stat-grid, .subject-summary-strip'],
    ['/classify', '.classify-toolbar'],
  ]
  for (const [route, selector] of routes) await checkPage(desktop, route, selector)
  await desktop.goto(`${appUrl}/`, { waitUntil: 'domcontentloaded' })
  await desktop.waitForSelector('.agent-now-input')
  await desktop.waitForSelector('.agent-next-actions')
  await desktop.waitForSelector('.agent-run-status')
  if (await desktop.locator('.agent-now').count() !== 1) throw new Error('Dashboard must render exactly one primary Agent action')
  if (await desktop.locator('.quick-action-list').count()) throw new Error('Dashboard still contains the old duplicate quick actions')
  await desktop.waitForSelector('.agent-observation-panel')

  await desktop.route('**/api/agent/chat', (route) => route.abort('failed'))
  await desktop.goto(`${appUrl}/agent`, { waitUntil: 'domcontentloaded' })
  await desktop.locator('.learning-agent-input input').fill('working memory vs short-term memory')
  await desktop.locator('.learning-agent-input .btn-primary').click()
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('agentActionDrafts')) return resolve(false)
      const tx = db.transaction('agentActionDrafts', 'readonly')
      const getAll = tx.objectStore('agentActionDrafts').getAll()
      getAll.onsuccess = () => resolve(getAll.result.some((draft) => draft.status === 'draft' && draft.tool === 'createStudyCard'))
      getAll.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 12_000)
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('agentRuns')) return resolve(false)
      const tx = db.transaction('agentRuns', 'readonly')
      const getAll = tx.objectStore('agentRuns').getAll()
      getAll.onsuccess = () => resolve(getAll.result.some((run) => run.status === 'waiting_confirmation' && Array.isArray(run.phaseHistory) && run.phaseHistory.some((phase) => phase.status === 'retrieving')))
      getAll.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 8_000)
  await desktop.locator('.agent-inbox-toggle').click()
  await desktop.locator('.agent-inbox-actions .btn-primary').first().click()
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('studyCards')) return resolve(false)
      const tx = db.transaction('studyCards', 'readonly')
      const getAll = tx.objectStore('studyCards').getAll()
      getAll.onsuccess = () => resolve(getAll.result.length > 0)
      getAll.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 8_000)
  await desktop.goto(`${appUrl}/explore`, { waitUntil: 'domcontentloaded' })
  await desktop.waitForSelector('.explore-card-content', { timeout: 8_000 }).catch(async (error) => {
    const debug = await desktop.evaluate(() => new Promise((resolve) => {
      const request = indexedDB.open('psychology-review-library')
      request.onsuccess = () => {
        const cards = request.result.transaction('studyCards', 'readonly').objectStore('studyCards').getAll()
        cards.onsuccess = () => resolve({ cards: cards.result, body: document.body.innerText.slice(0, 1000) })
        cards.onerror = () => resolve({ error: String(cards.error), body: document.body.innerText.slice(0, 1000) })
      }
      request.onerror = () => resolve({ error: String(request.error), body: document.body.innerText.slice(0, 1000) })
    }))
    throw new Error(`${error.message}; Explore debug: ${JSON.stringify(debug)}`)
  })
  await desktop.getByRole('button', { name: '生成例题' }).click()
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const tx = request.result.transaction('agentActionDrafts', 'readonly')
      const all = tx.objectStore('agentActionDrafts').getAll()
      all.onsuccess = () => resolve(all.result.some((draft) => draft.status === 'draft' && draft.tool === 'createQuestion'))
      all.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 8_000)
  if (!(await desktop.locator('.agent-inbox-body').isVisible().catch(() => false))) await desktop.locator('.agent-inbox-toggle').click()
  const questionDraftCard = desktop.locator('.agent-inbox-card').filter({ hasText: '生成练习' })
  await questionDraftCard.locator('.btn-primary').click()
  await questionDraftCard.waitFor({ state: 'detached', timeout: 8_000 })
  const generatedQuestionId = await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const tx = request.result.transaction('questionSets', 'readonly')
      const all = tx.objectStore('questionSets').getAll()
      all.onsuccess = () => {
        const question = all.result.flatMap((set) => set.questions).find((item) => item.generatedFromCardId)
        resolve(question?.id || '')
      }
      all.onerror = () => resolve('')
    }
    request.onerror = () => resolve('')
  }), 8_000)
  if (!generatedQuestionId) {
    const debug = await desktop.evaluate(() => new Promise((resolve) => {
      const request = indexedDB.open('psychology-review-library')
      request.onsuccess = () => {
        const tx = request.result.transaction(['agentActionDrafts', 'questionSets', 'toolExecutions'], 'readonly')
        const drafts = tx.objectStore('agentActionDrafts').getAll()
        const sets = tx.objectStore('questionSets').getAll()
        const executions = tx.objectStore('toolExecutions').getAll()
        tx.oncomplete = () => resolve({ drafts: drafts.result, sets: sets.result, executions: executions.result })
      }
      request.onerror = () => resolve({ error: String(request.error) })
    }))
    throw new Error(`Card-generated question was not persisted: ${JSON.stringify(debug)}`)
  }
  await desktop.goto(`${appUrl}/practice?question=${encodeURIComponent(generatedQuestionId)}`, { waitUntil: 'domcontentloaded' })
  await desktop.waitForSelector('.question-panel', { timeout: 8_000 }).catch(async (error) => {
    const debug = await desktop.evaluate((questionId) => new Promise((resolve) => {
      const request = indexedDB.open('psychology-review-library')
      request.onsuccess = () => {
        const sets = request.result.transaction('questionSets', 'readonly').objectStore('questionSets').getAll()
        sets.onsuccess = () => resolve({ questionId, sets: sets.result, url: location.href, body: document.body.innerText.slice(0, 1200) })
        sets.onerror = () => resolve({ questionId, error: String(sets.error), url: location.href, body: document.body.innerText.slice(0, 1200) })
      }
      request.onerror = () => resolve({ questionId, error: String(request.error), url: location.href, body: document.body.innerText.slice(0, 1200) })
    }), generatedQuestionId)
    throw new Error(`${error.message}; Practice debug: ${JSON.stringify(debug)}`)
  })
  await desktop.locator('.option').first().click()
  await desktop.getByRole('button', { name: '提交答案' }).click()
  await desktop.waitForSelector('.explanation.error')
  const practiceRecorded = await desktop.evaluate((questionId) => {
    const state = JSON.parse(localStorage.getItem('psychology-review-state-v5') || '{}')
    return state.answers?.some((answer) => answer.questionId === questionId && answer.correct === false) && state.mistakes?.some((mistake) => mistake.questionId === questionId)
  }, generatedQuestionId)
  if (!practiceRecorded) throw new Error('Practice result did not update answer and mistake evidence')
  await desktop.goto(`${appUrl}/`, { waitUntil: 'domcontentloaded' })
  await desktop.waitForSelector('.agent-now h2')
  if (!(await desktop.locator('.agent-now h2').innerText()).includes('答错')) throw new Error('Recent wrong answer did not update the next best action')

  await desktop.evaluate(async () => {
    const now = new Date().toISOString()
    const draft = { id: 'smoke-invalid-classify', sessionId: 'smoke-invalid', role: 'ClassifyAgent', intent: 'classify', tool: 'classifyContent', title: '无目标归类', description: '缺少写回目标', payload: {}, status: 'draft', retryCount: 0, createdAt: now, updatedAt: now }
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('psychology-review-library')
      request.onsuccess = () => {
        const tx = request.result.transaction('agentActionDrafts', 'readwrite')
        tx.objectStore('agentActionDrafts').put(draft)
        tx.oncomplete = resolve
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
    window.dispatchEvent(new CustomEvent('agent-drafts-updated'))
  })
  if (!(await desktop.locator('.agent-inbox-body').isVisible().catch(() => false))) await desktop.locator('.agent-inbox-toggle').click()
  const invalidCard = desktop.locator('.agent-inbox-card').filter({ hasText: '无目标归类' })
  await invalidCard.locator('.btn-primary').click()
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const get = request.result.transaction('agentActionDrafts', 'readonly').objectStore('agentActionDrafts').get('smoke-invalid-classify')
      get.onsuccess = () => resolve(get.result?.status === 'draft' && Boolean(get.result?.lastError) && get.result?.retryCount === 1)
      get.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 8_000)

  await desktop.unroute('**/api/agent/chat')

  await desktop.route('**/api/captures/analyze', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ kind: 'note', title: 'Explore smoke note', summary: 'memory note', integratedNote: 'Memory includes encoding, storage and retrieval.', questions: [], subjectId: 'general-psychology', chapterId: 'learning', confidence: 0.9 }),
  }))
  await desktop.goto(`${appUrl}/agent?mode=explore`, { waitUntil: 'domcontentloaded' })
  await desktop.locator('.explore-island-pill').click()
  await desktop.locator('.explore-island-tabs button').nth(1).click()
  await desktop.locator('.explore-island-content textarea').fill('Memory includes encoding, storage and retrieval.')
  await desktop.locator('.explore-island-content .btn').click()
  await waitForPageValue(desktop, () => new Promise((resolve) => {
    const request = indexedDB.open('psychology-review-library')
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(['notes', 'agentCaptureJobs'], 'readonly')
      const notes = tx.objectStore('notes').getAll()
      const jobs = tx.objectStore('agentCaptureJobs').getAll()
      tx.oncomplete = () => {
        const tx2 = db.transaction('agentRuns', 'readonly')
        const runs = tx2.objectStore('agentRuns').getAll()
        tx2.oncomplete = () => resolve(notes.result.length > 0 && jobs.result.some((job) => job.status === 'archived' && job.runId) && runs.result.some((run) => run.status === 'completed'))
        tx2.onerror = () => resolve(false)
      }
      tx.onerror = () => resolve(false)
    }
    request.onerror = () => resolve(false)
  }), 8_000)
  const undoVisible = await desktop.locator('.explore-island-status .btn').count()
  if (undoVisible) {
    await desktop.locator('.explore-island-status .btn').click()
    await waitForPageValue(desktop, () => new Promise((resolve) => {
      const request = indexedDB.open('psychology-review-library')
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction(['notes', 'agentCaptureJobs'], 'readonly')
        const notes = tx.objectStore('notes').getAll()
        const jobs = tx.objectStore('agentCaptureJobs').getAll()
        tx.oncomplete = () => {
          const tx2 = db.transaction('agentRuns', 'readonly')
          const runs = tx2.objectStore('agentRuns').getAll()
          tx2.oncomplete = () => resolve(notes.result.every((note) => note.title !== 'Explore smoke note') && jobs.result.some((job) => job.status === 'reverted') && runs.result.some((run) => run.status === 'reverted'))
          tx2.onerror = () => resolve(false)
        }
        tx.onerror = () => resolve(false)
      }
      request.onerror = () => resolve(false)
    }), 8_000)
  }
  await desktop.unroute('**/api/captures/analyze')
  await checkPage(desktop, '/agent?mode=explore', '.explore-dynamic-island')
  await desktop.waitForSelector('.explore-focus-frame')
  const exploreHasInbox = await desktop.locator('.agent-inbox-toggle').count()
  const exploreHasTopbar = await desktop.locator('.explore-focus-main .topbar').count()
  if (exploreHasInbox || exploreHasTopbar) throw new Error('Explore focus mode should hide topbar and inbox')
  await desktop.locator('.explore-island-pill').click()
  await desktop.waitForSelector('.explore-island-panel')

  await desktop.goto(`${appUrl}/`)
  await desktop.locator('.agent-inbox-toggle').click()
  await desktop.waitForSelector('.agent-inbox-body')

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await seedMinimalState(mobile)
  await checkPage(mobile, '/', '.mobile-menu')
  await mobile.locator('.mobile-menu').click()
  await mobile.waitForSelector('.sidebar.sidebar-open')
  await checkPage(mobile, '/agent?mode=explore', '.explore-dynamic-island')
  await checkPage(mobile, '/notes', '.notes-shell')

  await browser.close()
  console.log(JSON.stringify({ ok: true, frontendPort, apiOk: Boolean(health.ok), checkedRoutes: routes.length + 8 }, null, 2))
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
}).finally(() => {
  for (const child of children) if (!child.killed) child.kill()
})
