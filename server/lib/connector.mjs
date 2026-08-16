import { HttpError, connectorPath, readJsonFile, writeJsonFile } from './helpers.mjs'

export async function readConnectors() {
  const stored = await readJsonFile(connectorPath, { connectors: [] })
  return Array.isArray(stored.connectors) ? stored.connectors : []
}

export async function saveConnector(input) {
  const connectors = await readConnectors()
  const existing = connectors.findIndex((item) => item.id === input.id)
  const next = { id: input.id, displayName: String(input.displayName || input.id), connected: Boolean(input.connected), workspaceName: String(input.workspaceName || ''), baseUrl: String(input.baseUrl || ''), keyMask: String(input.keyMask || ''), updatedAt: new Date().toISOString() }
  if (existing >= 0) connectors[existing] = next
  else connectors.push(next)
  await writeJsonFile(connectorPath, { connectors })
  return connectors
}

export async function deleteConnector(id) {
  const connectors = (await readConnectors()).filter((item) => item.id !== id)
  await writeJsonFile(connectorPath, { connectors })
  return connectors
}

export async function rawConnector(id) {
  const connectors = await readConnectors()
  return connectors.find((item) => item.id === id) || null
}

function notionHeaders(token) {
  return { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Notion-Version': '2022-06-28' }
}

function noteBlocksToNotion(note) {
  const blocks = [{ object: 'block', type: 'heading_2', heading_2: { rich_text: [{ type: 'text', text: { content: note.title || '复习笔记' } }] } }]
  if (note.outline?.items?.length) blocks.push({ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: '大纲：' + note.outline.title } }] } }, ...note.outline.items.map((item) => ({ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: item } }] } })))
  for (const block of note.blocks || []) {
    const text = block.content || ''
    if (block.type === 'heading') blocks.push({ object: 'block', type: 'heading_' + (block.level || 2), ['heading_' + (block.level || 2)]: { rich_text: [{ type: 'text', text: { content: text } }] } })
    else if (block.type === 'paragraph') blocks.push({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: text } }] } })
    else if (block.type === 'list') blocks.push(...text.split('\n').filter(Boolean).map((item) => ({ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: item } }] } })))
    else if (block.type === 'quote') blocks.push({ object: 'block', type: 'quote', quote: { rich_text: [{ type: 'text', text: { content: text } }] } })
  }
  return blocks
}

function richTextPlain(value) {
  return Array.isArray(value) ? value.map((item) => item.plain_text || '').join('') : ''
}

function notionBlockToNoteBlock(block) {
  const type = block.type || 'paragraph'
  const content = block[type]
  if (type === 'heading_1') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'heading', content: richTextPlain(content?.rich_text), level: 1 }
  if (type === 'heading_2') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'heading', content: richTextPlain(content?.rich_text), level: 2 }
  if (type === 'heading_3') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'heading', content: richTextPlain(content?.rich_text), level: 3 }
  if (type === 'bulleted_list_item' || type === 'numbered_list_item') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'list', content: richTextPlain(content?.rich_text) }
  if (type === 'quote') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'quote', content: richTextPlain(content?.rich_text) }
  if (type === 'divider') return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'paragraph', content: '---' }
  return { id: 'nb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), type: 'paragraph', content: richTextPlain(content?.rich_text) }
}

export async function exportNotion(input) {
  const note = input.note
  if (!note) throw new HttpError('找不到笔记')
  const connector = await rawConnector('notion')
  if (!connector?.connected || !connector.baseUrl) throw new HttpError('请先连接 Notion')
  const parent = { database_id: input.databaseId || connector.workspaceName }
  const response = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: notionHeaders(connector.baseUrl),
    body: JSON.stringify({ parent, properties: { title: { title: [{ type: 'text', text: { content: note.title || '复习笔记' } }] } }, children: noteBlocksToNotion(note) }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new HttpError(data.message || 'Notion 导出失败', 502)
  return { ok: true, url: data.url || '', pageId: data.id || '' }
}

export async function importNotion(input) {
  const connector = await rawConnector('notion')
  if (!connector?.connected || !connector.baseUrl) throw new HttpError('请先连接 Notion')
  const pageId = input.pageId || ''
  if (!pageId) throw new HttpError('请提供 Notion 页面 ID')
  const response = await fetch('https://api.notion.com/v1/blocks/' + pageId + '/children', { headers: notionHeaders(connector.baseUrl) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new HttpError(data.message || 'Notion 导入失败', 502)
  const blocks = Array.isArray(data.results) ? data.results.map(notionBlockToNoteBlock) : []
  return { ok: true, blocks, title: '从 Notion 导入', pageId }
}