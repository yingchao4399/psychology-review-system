import JSZip from 'jszip'
import { archiveDb, attachmentDb, noteAssetDb, noteDb, questionSetDb } from './indexedDb'
import type { ArchiveItem, MistakeAttachment, Note, NoteAsset, QuestionSet } from './types'

const BACKUP_VERSION = 1

export interface ArchiveBackupManifest {
  version: number
  exportedAt: string
  archiveItems: Array<Omit<ArchiveItem, 'blob'> & { filePath: string; fingerprint: string }>
  questionSets: QuestionSet[]
  mistakeAttachments: MistakeAttachment[]
  notes?: Note[]
  noteAssets?: Array<Omit<NoteAsset, 'blob'> & { filePath: string; fingerprint: string }>
}

export interface ArchiveImportPlan {
  manifest: ArchiveBackupManifest
  archiveItems: ArchiveItem[]
  questionSets: QuestionSet[]
  attachments: MistakeAttachment[]
  notes: Note[]
  noteAssets: NoteAsset[]
  skippedFileCount: number
  skippedQuestionSetCount: number
  skippedAttachmentCount: number
  warnings: string[]
}

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || '未命名文件'
}

function fallbackHash(bytes: Uint8Array): string {
  let hash = 2166136261
  for (const byte of bytes) {
    hash ^= byte
    hash = Math.imul(hash, 16777619)
  }
  return `fnv1a-${(hash >>> 0).toString(16)}`
}

async function fingerprintBlob(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
  }
  return fallbackHash(bytes)
}

function isManifest(value: unknown): value is ArchiveBackupManifest {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<ArchiveBackupManifest>
  return candidate.version === BACKUP_VERSION
    && typeof candidate.exportedAt === 'string'
    && Array.isArray(candidate.archiveItems)
    && Array.isArray(candidate.questionSets)
    && Array.isArray(candidate.mistakeAttachments)
}

export async function exportArchiveZip(): Promise<Blob> {
  const [items, questionSets, attachments, notes, noteAssets] = await Promise.all([archiveDb.list(), questionSetDb.list(), attachmentDb.list(), noteDb.list(), noteAssetDb.list()])
  const zip = new JSZip()
  const manifestItems: ArchiveBackupManifest['archiveItems'] = []

  for (const item of items) {
    const filePath = `files/${item.id}-${safeFileName(item.name)}`
    manifestItems.push({
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      size: item.size,
      createdAt: item.createdAt,
      folder: item.folder,
      tags: item.tags,
      source: item.source,
      institutionId: item.institutionId,
      questionSetId: item.questionSetId,
      mistakeQuestionId: item.mistakeQuestionId,
      filePath,
      fingerprint: await fingerprintBlob(item.blob),
    })
    zip.file(filePath, item.blob)
  }
  const manifestAssets: NonNullable<ArchiveBackupManifest['noteAssets']> = []
  for (const asset of noteAssets) {
    const filePath = `note-assets/${asset.id}-${safeFileName(asset.name)}`
    manifestAssets.push({ id: asset.id, noteId: asset.noteId, name: asset.name, mimeType: asset.mimeType, size: asset.size, createdAt: asset.createdAt, filePath, fingerprint: await fingerprintBlob(asset.blob) })
    zip.file(filePath, asset.blob)
  }

  const manifest: ArchiveBackupManifest = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    archiveItems: manifestItems,
    questionSets,
    mistakeAttachments: attachments,
    notes,
    noteAssets: manifestAssets,
  }
  zip.file('manifest.json', JSON.stringify(manifest, null, 2))
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
}

export async function prepareArchiveImport(file: File): Promise<ArchiveImportPlan> {
  if (!file.name.toLowerCase().endsWith('.zip') && file.type !== 'application/zip') throw new Error('资料备份只支持 ZIP 文件')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const manifestFile = zip.file('manifest.json')
  if (!manifestFile) throw new Error('备份包缺少 manifest.json')
  const raw = JSON.parse(await manifestFile.async('text')) as unknown
  if (!isManifest(raw)) throw new Error('资料备份格式不正确或版本不受支持')

  const [existingItems, existingSets, existingAttachments] = await Promise.all([archiveDb.list(), questionSetDb.list(), attachmentDb.list()])
  const existingFingerprints = new Set(await Promise.all(existingItems.map((item) => fingerprintBlob(item.blob))))
  const existingIds = new Set(existingItems.map((item) => item.id))
  const archiveIdMap = new Map<string, string>()
  const archiveItems: ArchiveItem[] = []
  const noteAssets: NoteAsset[] = []
  const warnings: string[] = []
  let skippedFileCount = 0

  for (const item of raw.archiveItems) {
    if (!item.id || !item.name || !item.filePath || typeof item.fingerprint !== 'string') throw new Error(`备份文件条目无效：${item.name || '未命名'}`)
    const entry = zip.file(item.filePath)
    if (!entry) throw new Error(`备份包缺少原文件：${item.name}`)
    const bytes = await entry.async('uint8array')
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: item.mimeType || 'application/octet-stream' })
    const fingerprint = await fingerprintBlob(blob)
    if (existingFingerprints.has(fingerprint)) {
      skippedFileCount += 1
      archiveIdMap.set(item.id, existingItems.find((existing) => existing.size === item.size && existing.name === item.name)?.id ?? item.id)
      continue
    }
    const id = existingIds.has(item.id) ? `archive-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : item.id
    archiveIdMap.set(item.id, id)
    existingIds.add(id)
    archiveItems.push({
      id,
      name: item.name,
      mimeType: item.mimeType,
      size: item.size,
      createdAt: item.createdAt,
      folder: item.folder || '未分类',
      tags: Array.isArray(item.tags) ? item.tags : [],
      source: item.source,
      institutionId: item.institutionId,
      questionSetId: item.questionSetId,
      mistakeQuestionId: item.mistakeQuestionId,
      blob,
    })
    existingFingerprints.add(fingerprint)
  }

  const existingAssetIds = new Set((await noteAssetDb.list()).map((asset) => asset.id))
  for (const asset of raw.noteAssets ?? []) {
    if (!asset.id || !asset.name || !asset.filePath) throw new Error(`笔记图片条目无效：${asset.name || '未命名'}`)
    const entry = zip.file(asset.filePath)
    if (!entry) throw new Error(`备份包缺少笔记图片：${asset.name}`)
    const bytes = await entry.async('uint8array')
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: asset.mimeType || 'application/octet-stream' })
    if (existingAssetIds.has(asset.id)) continue
    existingAssetIds.add(asset.id)
    noteAssets.push({ id: asset.id, noteId: asset.noteId, name: asset.name, mimeType: asset.mimeType, size: asset.size, createdAt: asset.createdAt, blob })
  }

  const existingSetIds = new Set(existingSets.map((set) => set.id))
  const questionSets = raw.questionSets.filter((set) => {
    if (!set || typeof set.id !== 'string' || !Array.isArray(set.questions)) {
      warnings.push('发现无效题库条目，已跳过')
      return false
    }
    if (existingSetIds.has(set.id)) {
      warnings.push(`题库“${set.name}”已存在，已跳过`)
      return false
    }
    existingSetIds.add(set.id)
    return true
  })
  let skippedQuestionSetCount = raw.questionSets.length - questionSets.length

  const existingAttachmentIds = new Set(existingAttachments.map((attachment) => attachment.id))
  const attachments: MistakeAttachment[] = []
  let skippedAttachmentCount = 0
  for (const attachment of raw.mistakeAttachments) {
    if (!attachment || typeof attachment.id !== 'string' || typeof attachment.archiveItemId !== 'string') {
      skippedAttachmentCount += 1
      continue
    }
    if (existingAttachmentIds.has(attachment.id)) {
      skippedAttachmentCount += 1
      continue
    }
    const archiveItemId = archiveIdMap.get(attachment.archiveItemId)
    if (!archiveItemId) {
      skippedAttachmentCount += 1
      warnings.push(`附件 ${attachment.id} 找不到对应资料，已跳过`)
      continue
    }
    existingAttachmentIds.add(attachment.id)
    attachments.push({ ...attachment, archiveItemId })
  }

  return {
    manifest: raw,
    archiveItems,
    questionSets,
    attachments,
    notes: (raw.notes ?? []).filter((note) => note && typeof note.id === 'string') as Note[],
    noteAssets,
    skippedFileCount,
    skippedQuestionSetCount,
    skippedAttachmentCount,
    warnings,
  }
}

export async function commitArchiveImport(plan: ArchiveImportPlan): Promise<void> {
  const createdArchiveIds: string[] = []
  const createdSetIds: string[] = []
  const createdAttachmentIds: string[] = []
  const createdNoteIds: string[] = []
  const createdNoteAssetIds: string[] = []
  try {
    for (const item of plan.archiveItems) {
      await archiveDb.put(item)
      createdArchiveIds.push(item.id)
    }
    for (const set of plan.questionSets) {
      await questionSetDb.put(set)
      createdSetIds.push(set.id)
    }
    for (const attachment of plan.attachments) {
      await attachmentDb.put(attachment)
      createdAttachmentIds.push(attachment.id)
    }
    for (const note of plan.notes) {
      await noteDb.put(note)
      createdNoteIds.push(note.id)
    }
    for (const asset of plan.noteAssets) {
      await noteAssetDb.put(asset)
      createdNoteAssetIds.push(asset.id)
    }
  } catch (reason) {
    await Promise.allSettled([
      ...createdArchiveIds.map((id) => archiveDb.delete(id)),
      ...createdSetIds.map((id) => questionSetDb.delete(id)),
      ...createdAttachmentIds.map((id) => attachmentDb.delete(id)),
      ...createdNoteIds.map((id) => noteDb.delete(id)),
      ...createdNoteAssetIds.map((id) => noteAssetDb.delete(id)),
    ])
    throw reason
  }
}
