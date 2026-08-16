import JSZip from 'jszip'
import { chapters } from './content'
import { builtInSubjects, PENDING_SUBJECT_ID, subjectForChapter } from './domain/subjects'
import type { Question, QuestionSet } from './types'

export interface ImportError { row: number; message: string }
export interface ImportPreview { questions: Question[]; errors: ImportError[]; duplicateCount: number; sourceName: string }

function normalize(value: unknown): string { return String(value ?? '').trim() }
function fingerprint(stem: string, options: string[]): string { return `${stem.trim().toLowerCase()}|${options.map((option) => option.trim().toLowerCase()).join('|')}` }
function hash(value: string): string { let result = 5381; for (let index = 0; index < value.length; index += 1) result = ((result << 5) - result) ^ value.charCodeAt(index); return Math.abs(result).toString(36) }

function parseCsv(raw: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []; let cell = ''; let quoted = false
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index]
    if (char === '"' && raw[index + 1] === '"') { cell += '"'; index += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && raw[index + 1] === '\n') index += 1; row.push(cell); if (row.some((value) => value.trim())) rows.push(row); row = []; cell = '' }
    else cell += char
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const headers = rows.shift()?.map((header) => header.trim()) ?? []
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])))
}

async function parseXlsx(file: File): Promise<Record<string, string>[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const sharedXml = await zip.file('xl/sharedStrings.xml')?.async('text')
  const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('text')
  if (!sheetXml) throw new Error('XLSX 中未找到第一个工作表')
  const parser = new DOMParser()
  const shared = sharedXml ? Array.from(parser.parseFromString(sharedXml, 'application/xml').querySelectorAll('si')).map((node) => Array.from(node.querySelectorAll('t')).map((text) => text.textContent ?? '').join('')) : []
  const sheet = parser.parseFromString(sheetXml, 'application/xml')
  const rows = Array.from(sheet.querySelectorAll('row')).map((row) => {
    const values: Record<string, string> = {}
    row.querySelectorAll('c').forEach((cell) => {
      const ref = cell.getAttribute('r') ?? ''
      const column = ref.replace(/[0-9]/g, '')
      const value = cell.querySelector('v')?.textContent ?? cell.querySelector('t')?.textContent ?? ''
      values[column] = cell.getAttribute('t') === 's' ? shared[Number(value)] ?? '' : value
    })
    return values
  })
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row)))).sort((a, b) => a.length - b.length || a.localeCompare(b))
  const headers = columns.map((column) => rows[0]?.[column]?.trim() || column)
  return rows.slice(1).map((row) => Object.fromEntries(columns.map((column, index) => [headers[index], row[column] ?? ''])))
}

async function readRows(file: File): Promise<Record<string, unknown>[]> {
  const extension = file.name.toLowerCase().split('.').pop()
  if (extension === 'json') {
    const parsed = JSON.parse(await file.text())
    const list = Array.isArray(parsed) ? parsed : parsed.questions
    if (!Array.isArray(list)) throw new Error('JSON 必须是题目数组或包含 questions 数组')
    return list
  }
  if (extension === 'csv') return parseCsv(await file.text())
  if (extension === 'xlsx') return parseXlsx(file)
  throw new Error('题库导入只支持 JSON、CSV 和 XLSX')
}

function value(row: Record<string, unknown>, names: string[]): string {
  const lowerNames = names.map((name) => name.trim().toLowerCase())
  const key = Object.keys(row).find((candidate) => lowerNames.includes(candidate.trim().toLowerCase()))
  return normalize(key ? row[key] : '')
}

function optionsFrom(row: Record<string, unknown>): string[] {
  const direct = row.options
  if (Array.isArray(direct)) return direct.map(normalize).filter(Boolean)
  if (typeof direct === 'string' && direct.includes('|')) return direct.split('|').map((item) => item.trim()).filter(Boolean)
  return ['a', 'b', 'c', 'd'].map((letter) => value(row, [letter, `选项${letter.toUpperCase()}`, `option${letter}`])).filter(Boolean)
}

function answerIndex(answer: string, options: string[]): number {
  if (/^[A-D]$/i.test(answer)) return answer.toUpperCase().charCodeAt(0) - 65
  const number = Number(answer)
  if (Number.isInteger(number) && number >= 0 && number < options.length) return number
  return options.findIndex((option) => option === answer)
}

function matchSubject(raw: string) {
  if (!raw) return undefined
  return builtInSubjects.find((subject) => subject.id === raw || subject.name === raw || subject.alias === raw)
}

export async function previewQuestionImport(file: File, existing: Question[] = []): Promise<ImportPreview> {
  const rows = await readRows(file)
  const errors: ImportError[] = []
  const questions: Question[] = []
  const known = new Set(existing.map((question) => fingerprint(question.stem, question.options)))
  rows.forEach((row, index) => {
    const stem = value(row, ['stem', 'question', '题干', '题目'])
    const options = optionsFrom(row)
    const answer = answerIndex(value(row, ['answer', 'correct', '答案', '正确答案']), options)
    if (!stem || options.length < 2 || answer < 0 || answer >= options.length) { errors.push({ row: index + 2, message: '缺少题干、至少两个选项或有效答案' }); return }
    const key = fingerprint(stem, options)
    if (known.has(key)) return
    known.add(key)
    const chapterValue = value(row, ['chapter', 'module', '章节', '模块'])
    const subjectValue = value(row, ['subject', '科目'])
    const chapter = chapters.find((item) => item.id === chapterValue || item.title === chapterValue)
    const subject = matchSubject(subjectValue)
    const subjectId = subject?.id ?? (chapter ? chapter.subjectId ?? subjectForChapter(chapter.id) : PENDING_SUBJECT_ID)
    questions.push({
      id: `import-${hash(key)}`,
      subjectId,
      chapterId: chapter?.id ?? 'intro',
      knowledgePointId: `import-kp-${hash(key)}`,
      type: 'single',
      stem,
      options,
      answer,
      explanation: value(row, ['explanation', '解析']) || '暂无解析，请在练习后补充。',
      tags: value(row, ['tags', '标签']).split(/[|,，、]/).map((tag) => tag.trim()).filter(Boolean),
      difficulty: (['基础', '进阶', '挑战'] as const).includes(value(row, ['difficulty', '难度']) as never) ? value(row, ['difficulty', '难度']) as Question['difficulty'] : '基础',
      frequency: (['高频', '常考', '了解'] as const).includes(value(row, ['frequency', '考频']) as never) ? value(row, ['frequency', '考频']) as Question['frequency'] : '了解',
      sourceType: '导入题库',
    })
  })
  return { questions, errors, duplicateCount: rows.length - errors.length - questions.length, sourceName: file.name }
}

export function makeQuestionSet(name: string, preview: ImportPreview): QuestionSet {
  const id = `set-${Date.now()}`
  return { id, name, sourceFileName: preview.sourceName, createdAt: new Date().toISOString(), questions: preview.questions.map((question) => ({ ...question, questionSetId: id })) }
}
