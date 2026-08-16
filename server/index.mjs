import http from 'node:http'
import { unlink } from 'node:fs/promises'

import {
  HttpError, send, readJson, configPath, firstPathname,
} from './lib/helpers.mjs'
import {
  providerPresets, publicProvider, publicLegacyConfig, resolvedProviders,
  saveProvider, deleteProvider, setDefaultProvider,
  testProvider, testVisionProvider,
  modelTaskTypes, readModelAssignments, saveModelAssignments, testModelAssignment,
  analyzeMistake, analyzeNoteImage, integrateNote,
  explore, generateExploreCard, generateExploreQuestions, summarizeExplorePath,
  explainTermEndpoint, selectionActionEndpoint, reciteGenerateEndpoint, noteToMarkdown,
} from './lib/provider.mjs'
import {
  analyzeCapture, agentChat, agentPlan, agentTool, summarizeAgentContext, health,
} from './lib/agent.mjs'
import {
  readConnectors, saveConnector, deleteConnector, exportNotion, importNotion,
} from './lib/connector.mjs'

const port = Number(process.env.PORT || 8787)

const server = http.createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5173',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
    })
    response.end()
    return
  }
  try {
    const pathname = firstPathname(request.url)

    // Health
    if (request.method === 'GET' && pathname === '/api/health')
      return send(response, 200, await health())

    // Provider management
    if (request.method === 'GET' && pathname === '/api/providers')
      return send(response, 200, { presets: providerPresets, providers: (await resolvedProviders()).map(publicProvider) })
    if (request.method === 'PUT' && pathname === '/api/providers')
      return send(response, 200, { providers: await saveProvider(await readJson(request)) })
    if (request.method === 'DELETE' && pathname.startsWith('/api/providers/'))
      return send(response, 200, { providers: await deleteProvider(decodeURIComponent(pathname.split('/').pop())) })
    if (request.method === 'POST' && pathname.endsWith('/default') && pathname.startsWith('/api/providers/'))
      return send(response, 200, { providers: await setDefaultProvider(decodeURIComponent(pathname.split('/').at(-2))) })
    if (request.method === 'POST' && pathname.endsWith('/test-vision') && pathname.startsWith('/api/providers/'))
      return send(response, 200, await testVisionProvider(decodeURIComponent(pathname.split('/').at(-2))))
    if (request.method === 'POST' && pathname.endsWith('/test') && pathname.startsWith('/api/providers/'))
      return send(response, 200, await testProvider(decodeURIComponent(pathname.split('/').at(-2))))

    // Legacy config
    if (request.method === 'GET' && pathname === '/api/config')
      return send(response, 200, await publicLegacyConfig())
    if (request.method === 'PUT' && pathname === '/api/config')
      return send(response, 200, (await saveProvider({ ...(await readJson(request)), name: '默认模型', provider: 'custom', isDefault: true })).find((item) => item.isDefault))
    if (request.method === 'DELETE' && pathname === '/api/config') {
      await unlink(configPath).catch((error) => { if (error?.code !== 'ENOENT') throw error })
      return send(response, 200, { providers: (await resolvedProviders()).map(publicProvider) })
    }
    if (request.method === 'POST' && pathname === '/api/config/test')
      return send(response, 200, await testProvider())

    // AI endpoints
    if (request.method === 'POST' && pathname === '/api/analyze-mistake')
      return send(response, 200, await analyzeMistake(request))
    if (request.method === 'POST' && pathname === '/api/ai/note-image')
      return send(response, 200, await analyzeNoteImage(request))
    if (request.method === 'POST' && pathname === '/api/ai/note')
      return send(response, 200, await integrateNote(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/notes/export-markdown')
      return send(response, 200, { markdown: noteToMarkdown((await readJson(request, 512 * 1024)).note) })
    if (request.method === 'POST' && pathname === '/api/explore')
      return send(response, 200, await explore(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/explore/generate-card')
      return send(response, 200, await generateExploreCard(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/explore/generate-questions')
      return send(response, 200, await generateExploreQuestions(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/explore/summarize-path')
      return send(response, 200, await summarizeExplorePath(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/terms/explain')
      return send(response, 200, await explainTermEndpoint(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/selection/action')
      return send(response, 200, await selectionActionEndpoint(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/recite/generate')
      return send(response, 200, await reciteGenerateEndpoint(await readJson(request, 512 * 1024)))
    if (request.method === 'POST' && pathname === '/api/captures/analyze')
      return send(response, 200, await analyzeCapture(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/agent/chat')
      return send(response, 200, await agentChat(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/agent/plan')
      return send(response, 200, await agentPlan(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/agent/tool')
      return send(response, 200, await agentTool(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/agent/summarize-context')
      return send(response, 200, await summarizeAgentContext(await readJson(request, 768 * 1024)))

    // Model assignments
    if (request.method === 'GET' && pathname === '/api/model-assignments')
      return send(response, 200, { tasks: modelTaskTypes, assignments: await readModelAssignments(), providers: (await resolvedProviders()).map(publicProvider) })
    if (request.method === 'PUT' && pathname === '/api/model-assignments')
      return send(response, 200, { assignments: await saveModelAssignments(await readJson(request, 512 * 1024)) })
    if (request.method === 'POST' && pathname === '/api/model-assignments/test')
      return send(response, 200, await testModelAssignment(await readJson(request)))

    // Connectors
    if (request.method === 'GET' && pathname === '/api/connectors')
      return send(response, 200, { connectors: await readConnectors() })
    if (request.method === 'PUT' && pathname === '/api/connectors')
      return send(response, 200, { connectors: await saveConnector(await readJson(request)) })
    if (request.method === 'DELETE' && pathname.startsWith('/api/connectors/'))
      return send(response, 200, { connectors: await deleteConnector(decodeURIComponent(pathname.split('/').pop())) })
    if (request.method === 'POST' && pathname === '/api/connectors/notion/export')
      return send(response, 200, await exportNotion(await readJson(request, 768 * 1024)))
    if (request.method === 'POST' && pathname === '/api/connectors/notion/import')
      return send(response, 200, await importNotion(await readJson(request)))

    return send(response, 404, { error: 'Not found' })
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    return send(response, status, { error: error instanceof Error ? error.message : '请求失败' })
  }
})

server.listen(port, '127.0.0.1', () => console.log('Local AI proxy listening on http://127.0.0.1:' + port))