import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const localDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.local')
export const configPath = process.env.API_CONFIG_PATH || path.join(localDir, 'api-config.json')
export const connectorPath = process.env.CONNECTOR_CONFIG_PATH || path.join(localDir, 'connectors.json')
export const assignmentPath = process.env.MODEL_ASSIGNMENT_PATH || path.join(localDir, 'model-assignments.json')

export class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}

export function send(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': 'http://127.0.0.1:5173',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(body))
}

export async function readJson(request, limit = 256 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > limit) throw new HttpError("配置内容过大", 413)
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { throw new HttpError("请求 JSON 格式无效") }
}

export async function readJsonFile(filePath, fallback) {
  try {
    const value = JSON.parse(await readFile(filePath, 'utf8'))
    return value && typeof value === 'object' ? value : fallback
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw new HttpError("无法读取本地配置", 500)
  }
}

export async function writeJsonFile(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
}

export function mask(secret = '') {
  return secret ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" + secret.slice(-4) : ''
}

export function extractJson(content) {
  const text = typeof content === 'string' ? content.replace(/^`(?:json)?/i, '').replace(/`$/, '').trim() : content
  return typeof text === 'string' ? JSON.parse(text) : text
}

export function firstPathname(url = '') {
  return new URL(url, 'http://127.0.0.1').pathname
}

export function agentUid(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
}
