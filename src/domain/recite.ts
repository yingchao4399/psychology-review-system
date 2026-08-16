import { normalizeStudyCard } from './explore'
import type { ExamCode, ReciteItem, ReciteItemSourceType, ReciteMode, RecitePack, SelectionActionDraft, SelectionActionType, StudyCard, TextSelectionSource } from '../types'

export const DEFAULT_RECITE_PACK_ID = 'default-recite-pack'

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultRecitePack(examCode: ExamCode = '312'): RecitePack {
  const now = new Date().toISOString()
  return { id: DEFAULT_RECITE_PACK_ID, name: '考前背诵包', examCode, createdAt: now, updatedAt: now }
}

export function createReciteItem(input: { packId?: string; sourceType: ReciteItemSourceType; sourceId: string; title: string; content: string; examCode: ExamCode; subjectId?: string; chapterId?: string; tags?: string[] }): ReciteItem {
  const now = new Date().toISOString()
  return {
    id: `recite-${input.sourceType}-${input.sourceId}`,
    packId: input.packId || DEFAULT_RECITE_PACK_ID,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    title: input.title.trim() || '未命名背诵项',
    content: input.content.trim() || '暂无内容',
    subjectId: input.subjectId,
    chapterId: input.chapterId,
    examCode: input.examCode,
    tags: input.tags ?? [],
    status: 'new',
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  }
}

export function reciteItemFromCard(card: StudyCard): ReciteItem {
  const normalized = normalizeStudyCard(card)
  const content = [
    `\u6b63\u9762\uff1a${normalized.front || normalized.title}`,
    `\u80cc\u9762\uff1a${normalized.back || normalized.content}`,
    normalized.hint ? `\u63d0\u793a\uff1a${normalized.hint}` : '',
    normalized.mnemonic ? `\u8bb0\u5fc6\u53e5\uff1a${normalized.mnemonic}` : '',
    normalized.examTrap ? `\u8003\u6cd5/\u9677\u9631\uff1a${normalized.examTrap}` : '',
  ].filter(Boolean).join('\n')
  return createReciteItem({
    sourceType: 'studyCard',
    sourceId: card.id,
    title: normalized.front || normalized.title,
    content,
    examCode: card.examCode,
    subjectId: card.subjectId,
    chapterId: card.chapterId,
    tags: Array.from(new Set([...(card.tags ?? []), ...(normalized.keywords ?? [])])).slice(0, 8),
  })
}

export function reciteItemFromSelection(selection: TextSelectionSource, title = '选区背诵') {
  return createReciteItem({ sourceType: 'selection', sourceId: selection.id, title, content: selection.text, examCode: selection.examCode, subjectId: selection.subjectId, chapterId: selection.chapterId, tags: ['选区'] })
}

export function markReciteReviewed(item: ReciteItem, mastered = false): ReciteItem {
  return { ...item, status: mastered ? 'mastered' : 'reviewing', reviewCount: item.reviewCount + 1, lastReviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
}

export function reciteModeContent(item: ReciteItem, mode: ReciteMode) {
  if (mode === 'quick3') {
    return `3 分钟速背：
1. 标题：${item.title}
2. 关键词：${item.tags.slice(0, 3).join('、') || '定义、机制、考法'}
3. 一句话：${item.content.slice(0, 110)}
4. 自测：闭眼复述“它是什么、为什么重要、怎么考”。`
  }
  if (mode === 'review10') {
    return `10 分钟复盘：
- 先默写定义
- 再说出例子、实验或应用场景
- 最后用一道题检查边界

材料：
${item.content}`
  }
  if (mode === 'trap') {
    return `选择题陷阱版：
围绕“${item.title}”重点警惕：
1. 概念偷换
2. 适用范围扩大
3. 因果倒置
4. 实验结论混淆

原始材料：
${item.content}`
  }
  return `简答题模板版：
定义：……
机制/理论：……
例子/实验：……
评价或应用：……

可用素材：
${item.content}`
}

export function createSelectionDraft(selection: TextSelectionSource, action: SelectionActionType): SelectionActionDraft {
  const now = new Date().toISOString()
  const titles: Record<SelectionActionType, string> = { explain: '解释这段', question: '生成选择题', note: '加入笔记', recite: '加入背诵包', confusing: '易混点', explore: '开启探索' }
  return { id: uid('draft'), selectionSourceId: selection.id, action, title: titles[action], content: `${titles[action]}：${selection.text}`, status: 'draft', createdAt: now, updatedAt: now }
}

export function reciteStats(items: ReciteItem[]) {
  const mastered = items.filter((item) => item.status === 'mastered').length
  const reviews = items.reduce((sum, item) => sum + item.reviewCount, 0)
  return {
    total: items.length,
    mastered,
    reviewing: items.filter((item) => item.status === 'reviewing').length,
    reviews,
    masteryRate: items.length ? Math.round(mastered / items.length * 100) : 0,
  }
}
