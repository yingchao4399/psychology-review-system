export type QuestionType = 'single'
export type TaskType = 'learn' | 'practice' | 'review' | 'note' | 'explore' | 'recite'
export type MistakeStatus = 'learning' | 'reviewing' | 'mastered'
export type ProgramType = '学硕' | '专硕'
export type ExamCode = '312' | '347' | 'custom'
export type TimeSlot = 'morning' | 'afternoon' | 'evening'
export type NoteBlockType = 'heading' | 'paragraph' | 'list' | 'quote' | 'image' | 'archive' | 'studyCard'
export type AiProviderType = 'kimi' | 'zhipu' | 'qwen' | 'openai' | 'custom'
export type ExternalProviderType = 'feishu' | 'notion' | 'ima'

export interface SubjectChapter {
  id: string
  subjectId?: string
  index: number
  title: string
  description: string
  color: string
  estimatedMinutes: number
}

export interface KnowledgePoint {
  id: string
  subjectId?: string
  chapterId: string
  title: string
  summary: string
    importance: '重点' | '基础' | '拓展'
}

export interface Question {
  id: string
  subjectId?: string
  chapterId: string
  knowledgePointId: string
  type: QuestionType
  stem: string
  options: string[]
  answer: number
  explanation: string
  tags: string[]
    difficulty: '基础' | '进阶' | '挑战'
    frequency: '高频' | '常考' | '常规' | '了解'
    sourceType: '原创复习题' | '导入题库' | '用户录入'
  questionSetId?: string
  generatedFromCardId?: string
  practiceReady?: boolean
  manualAnswer?: string
  userNote?: string
}

export interface AvailabilitySlots {
  morning: number
  afternoon: number
  evening: number
}

export interface UserSettings {
  examDate: string
  dailyMinutes: number
  candidateName: string
  programType: ProgramType
  examCode: ExamCode
  customExamCode?: string
  subjectPlanId?: string
  slots: AvailabilitySlots
  updatedAt: string
}

export interface DailyTask {
  id: string
  date: string
  type: TaskType
  title: string
  minutes: number
  targetId: string
  subjectId?: string
  chapterId?: string
  completed: boolean
  slot: TimeSlot
  carriedFrom?: string
}

export interface DailyPlan {
  date: string
  generatedAt: string
  budgetMinutes: number
  tasks: DailyTask[]
}

export interface AnswerRecord {
  id: string
  questionId: string
  selected: number
  correct: boolean
  answeredAt: string
  date: string
  durationSeconds: number
}

export interface ReviewEvent {
  date: string
  correct: boolean
  stageAfter: number
}

export interface MistakeRecord {
  questionId: string
  status: MistakeStatus
  reviewStage: number
  consecutiveCorrect: number
  nextReviewDate: string
  createdAt: string
  lastReviewedAt?: string
  history: ReviewEvent[]
  linkedCardIds?: string[]
}

export interface ActivityRecord {
  id: string
  date: string
  timestamp: string
  type: 'learn' | 'practice' | 'review' | 'note' | 'explore' | 'recite' | 'checkin'
  minutes: number
  subjectId?: string
  chapterId?: string
  questionId?: string
  noteId?: string
  cardId?: string
  reciteItemId?: string
}

export interface StorageState {
  schemaVersion: 5
  settings: UserSettings | null
  subjects: StudySubject[]
  subjectPlans: ExamSubjectPlan[]
  institutions: InstitutionProfile[]
  plans: Record<string, DailyPlan>
  knowledgeProgress: Record<string, boolean>
  answers: AnswerRecord[]
  mistakes: MistakeRecord[]
  activities: ActivityRecord[]
  checkIns: string[]
}

export interface BookRecommendation {
  id: string
  title: string
  author: string
  publisher?: string
  note?: string
  url?: string
  status: '未开始' | '阅读中' | '已完成'
}

export interface InstitutionProfile {
  id: string
  name: string
  programType: ProgramType
  examCode: ExamCode
  customExamCode?: string
  subjectPlanId?: string
  officialUrl?: string
  note?: string
  isPrimary: boolean
  books: BookRecommendation[]
}

export interface ArchiveItem {
  id: string
  name: string
  mimeType: string
  size: number
  createdAt: string
  folder: string
  tags: string[]
  source?: string
  subjectId?: string
  chapterId?: string
  institutionId?: string
  questionSetId?: string
  mistakeQuestionId?: string
  blob: Blob
}

export interface QuestionSet {
  id: string
  name: string
  sourceFileName: string
  createdAt: string
  questions: Question[]
  system?: boolean
}

export interface MistakeAttachment {
  id: string
  mistakeQuestionId: string
  archiveItemId: string
  createdAt: string
  analysis?: MistakeAnalysisResult
}

export interface MistakeAnalysisResult {
  recognizedText: string
  subject: string
  chapterSuggestion?: string
  knowledgePointSuggestions: string[]
  userAnswer?: string
  correctAnswer?: string
  errorType: string
  explanation: string
  reviewAdvice: string
  confidence: number
}

export interface NoteBlock {
  id: string
  type: NoteBlockType
  content: string
  level?: 1 | 2 | 3
  assetId?: string
  archiveItemId?: string
  studyCardId?: string
  selectionSourceId?: string
}

export type StudyCardSourceType = 'prompt' | 'knowledge' | 'mistake' | 'archive' | 'note' | 'institution' | 'ai'
export type StudyCardStatus = 'new' | 'exploring' | 'weak' | 'mastered'
export type StudyCardReviewGrade = 'again' | 'hard' | 'good'
export type ExplorationRelation = 'drilldown' | 'diverge' | 'compare' | 'summarize' | 'practice' | 'custom' | 'deepen' | 'example' | 'compress' | 'mnemonic' | 'question'
export type TextSelectionSourceType = 'explore-card' | 'note-block' | 'archive-text' | 'mistake-explanation' | 'term'
export type SelectionActionType = 'explain' | 'question' | 'note' | 'recite' | 'confusing' | 'explore'
export type ReciteItemSourceType = 'studyCard' | 'term' | 'mistake' | 'noteBlock' | 'archiveSelection' | 'selection'
export type ReciteMode = 'quick3' | 'review10' | 'trap' | 'essay'
export type ModelTaskType = 'quickExplain' | 'deepExplore' | 'visionOcr' | 'mistakeAnalysis' | 'questionGeneration' | 'noteIntegration'

export interface StudySubject {
  id: string
  name: string
  alias?: string
  description: string
  examCodes: ExamCode[]
  enabled: boolean
  order: number
  color: string
  estimatedMinutes: number
  isBuiltIn: boolean
  sourceTemplateId?: string
}

export interface StudyModule extends SubjectChapter {
  subjectId: string
}

export interface SubjectTemplate {
  id: string
  name: string
  examCode: ExamCode
  subjectIds: string[]
}

export interface ExamSubjectPlan {
  id: string
  name: string
  examCode: ExamCode
  subjectIds: string[]
  updatedAt: string
}

export interface SubjectProgress {
  subjectId: string
  progress: number
  questionCount: number
  mistakeCount: number
  reciteCount: number
}

export type ClassifiableItemType = 'question' | 'archive' | 'note' | 'mistake' | 'studyCard' | 'reciteItem'

export interface ClassifiableItem {
  id: string
  type: ClassifiableItemType
  title: string
  subjectId?: string
  chapterId?: string
  knowledgePointId?: string
  questionSetId?: string
  sourceId?: string
  createdAt: string
  detail?: string
}

export interface ClassificationPatch {
  subjectId: string
  chapterId?: string
  knowledgePointId?: string
}

export interface SubjectPlanCoverage {
  subjectId: string
  subjectName: string
  enabled: boolean
  estimatedMinutes: number
  questionCount: number
  noteCount: number
  archiveCount: number
  mistakeCount: number
  reciteCount: number
  answeredCount: number
  wrongCount: number
  coverageRate: number
  warnings: string[]
}

export interface FocusSession {
  id: string
  date: string
  startedAt: string
  completedAt?: string
  steps: Array<{ type: TaskType | 'quiz' | 'reflection'; title: string; minutes: number; completed: boolean }>
}

export interface AiExplorationDraft {
  title: string
  content: string
  keyPoints: string[]
  outline: string[]
  mnemonic?: string
  reviewAdvice: string
  confidence: number
}

export interface GeneratedPracticeItem {
  stem: string
  options: string[]
  answer: number
  explanation: string
  difficulty: '基础' | '进阶' | '挑战'
  frequency: '高频' | '常考' | '常规' | '了解'
}

export interface StudyCard {
  id: string
  title: string
  content: string
  front?: string
  back?: string
  hint?: string
  keywords?: string[]
  confusingPoints?: string[]
  examTrap?: string
  mnemonic?: string
  reviewCount?: number
  lastReviewedAt?: string
  nextReviewDate?: string
  sourceType: StudyCardSourceType
  sourceId?: string
  examCode: ExamCode
  customExamCode?: string
  subjectId?: string
  chapterId?: string
  knowledgePointIds: string[]
  tags: string[]
  status: StudyCardStatus
  aiDraft?: AiExplorationDraft
  savedToNoteId?: string
  generatedQuestionIds?: string[]
  contextSummary?: string
  upstreamCardId?: string
  selectionSourceId?: string
  createdAt: string
  updatedAt: string
}

export interface ExplorationSession {
  id: string
  title: string
  originType: StudyCardSourceType
  originId?: string
  examCode: ExamCode
  chapterId?: string
  createdAt: string
  updatedAt: string
}

export interface ExplorationNode {
  id: string
  sessionId: string
  cardId: string
  parentNodeId?: string
  title: string
  createdAt: string
}

export interface ExplorationEdge {
  id: string
  sessionId: string
  fromNodeId: string
  toNodeId: string
  relation: ExplorationRelation
  label: string
  createdAt: string
}

export interface TermEntry {
  id: string
  term: string
  aliases: string[]
  chapterId: string
  knowledgePointId: string
  summary: string
  importance: '重点' | '基础' | '拓展'
}

export interface TermAnnotation {
  id: string
  termId: string
  sourceType: TextSelectionSourceType
  sourceId: string
  text: string
  start: number
  end: number
  createdAt: string
}

export interface TextSelectionSource {
  id: string
  sourceType: TextSelectionSourceType
  sourceId: string
  text: string
  subjectId?: string
  chapterId?: string
  examCode: ExamCode
  customExamCode?: string
  createdAt: string
}

export interface SelectionActionDraft {
  id: string
  selectionSourceId: string
  action: SelectionActionType
  title: string
  content: string
  status: 'draft' | 'applied' | 'discarded'
  lastError?: string
  retryCount?: number
  createdAt: string
  updatedAt: string
}

export interface RecitePack {
  id: string
  name: string
  examCode: ExamCode
  subjectId?: string
  chapterId?: string
  createdAt: string
  updatedAt: string
}

export interface ReciteItem {
  id: string
  packId: string
  sourceType: ReciteItemSourceType
  sourceId: string
  title: string
  content: string
  subjectId?: string
  chapterId?: string
  examCode: ExamCode
  tags: string[]
  status: 'new' | 'reviewing' | 'mastered'
  reviewCount: number
  lastReviewedAt?: string
  createdAt: string
  updatedAt: string
}

export interface NoteOutline {
  title: string
  items: string[]
}

export interface MindMapNode {
  id: string
  title: string
  children: MindMapNode[]
}

export interface NoteAiDraft {
  recognizedText: string
  integratedNote: string
  outline: NoteOutline
  mindMap: MindMapNode
  knowledgePointSuggestions: string[]
  reviewAdvice: string
  confidence: number
}

export interface Note {
  id: string
  title: string
  examCode: ExamCode
  customExamCode?: string
  subjectId?: string
  chapterId?: string
  knowledgePointIds: string[]
  institutionId?: string
  questionSetId?: string
  mistakeQuestionId?: string
  tags: string[]
  blocks: NoteBlock[]
  outline?: NoteOutline
  mindMap?: MindMapNode
  aiDraft?: NoteAiDraft
  sourceLinks: Array<{ provider: ExternalProviderType | 'link'; url: string; title?: string }>
  syncStatus: 'local' | 'pending' | 'synced' | 'conflict'
  reviewStatus?: 'new' | 'reviewing' | 'reviewed'
  lastReviewedAt?: string
  exportedAt?: string
  createdAt: string
  updatedAt: string
}

export interface NoteAsset {
  id: string
  noteId: string
  name: string
  mimeType: string
  size: number
  createdAt: string
  blob: Blob
}

export interface NoteSyncLink {
  id: string
  noteId: string
  provider: ExternalProviderType
  externalId?: string
  externalUrl?: string
  status: 'pending' | 'synced' | 'conflict' | 'error'
  updatedAt: string
  message?: string
}

export interface AiJob {
  id: string
  noteId: string
  assetId?: string
  type: 'ocr' | 'integrate' | 'outline' | 'mindmap'
  status: 'queued' | 'running' | 'done' | 'error'
  retryCount: number
  createdAt: string
  updatedAt: string
  error?: string
}

export interface NoteFilter {
  search: string
  examCode: ExamCode | 'all'
  subjectId: string
  chapterId: string
  tag: string
  institutionId: string
  aiDraft: 'all' | 'with-draft' | 'without-draft'
}

export interface StartupHealthCheck {
  ok: boolean
  frontendPort: number
  apiPort: number
  providersConfigured: number
  connectorsConfigured: number
  timestamp: string
}

export interface SyncConflictDraft {
  id: string
  noteId: string
  provider: ExternalProviderType
  localUpdatedAt: string
  remoteUpdatedAt: string
  remoteTitle: string
  remoteBlocks: NoteBlock[]
  createdAt: string
}

export interface ExternalConnector {
  id: ExternalProviderType
  displayName: string
  connected: boolean
  workspaceName?: string
  baseUrl?: string
  keyMask?: string
  updatedAt?: string
}

export interface AiProviderConfig {
  id: string
  name: string
  provider: AiProviderType
  baseUrl: string
  model: string
  capabilities: Array<'text' | 'vision' | 'json'>
  isDefault: boolean
  configured: boolean
  hasApiKey: boolean
  keyMask: string
  source: 'local' | 'environment'
}

export interface ModelTaskAssignment {
  task: ModelTaskType
  providerId: string
  updatedAt: string
}
export type AgentRole = 'StudyOrchestratorAgent' | 'ExploreAgent' | 'ClassifyAgent' | 'MistakeCoachAgent' | 'PlannerAgent' | 'ReciteAgent' | 'NoteAgent'
export type AgentIntent = 'plan' | 'explore' | 'classify' | 'mistake' | 'recite' | 'note' | 'unknown'
export type AgentToolName = 'createStudyCard' | 'createNote' | 'createQuestion' | 'createReciteItem' | 'createPlanTask' | 'classifyContent' | 'summarizeContext' | 'reviewMistake'
export type AgentWorkspace = 'agent' | 'knowledge' | 'practice' | 'mistake' | 'plan' | 'stats' | 'note' | 'archive' | 'recite' | 'classify'
export type AgentToolPermission = 'read' | 'draft' | 'writeAfterConfirm'
export type AgentRunStatus = 'observing' | 'retrieving' | 'deciding' | 'drafting' | 'waiting_confirmation' | 'committing' | 'completed' | 'failed' | 'reverted'
export interface AgentRunPhase { status: AgentRunStatus; at: string; message: string }

export interface AgentTaskInboxItem {
  draftId: string
  title: string
  workspace: AgentWorkspace
  tool: AgentToolName
  createdAt: string
}

export interface AgentToolDefinition {
  name: AgentToolName
  label: string
  workspace: AgentWorkspace
  permission: AgentToolPermission
  description: string
  outputType?: 'studyCard' | 'note' | 'question' | 'reciteItem' | 'planTask' | 'classification' | 'mistakeReview' | 'summary'
  supportsUndo?: boolean
  validate?: string
  fallback?: string
}

export interface AgentContextPanel {
  label: string
  value: string | number
  tone?: 'teal' | 'blue' | 'amber' | 'coral'
  href?: string
}

export interface AgentDashboardInsight {
  id: string
  title: string
  description: string
  workspace: AgentWorkspace
  priority: 'low' | 'medium' | 'high'
  href?: string
  reason?: string
  evidenceIds?: string[]
  actionPrompt?: string
  cta?: string
}

export interface AgentContextSnapshot {
  date: string
  candidateName: string
  examCode: ExamCode | 'custom'
  activeSubjectCount: number
  todayTaskCount: number
  unfinishedTaskCount: number
  dueMistakeCount: number
  recentWrongCount: number
  pendingClassificationCount: number
  noteCount: number
  archiveCount: number
  reciteCount: number
  recentFocus: string[]
  evidence: AgentEvidence[]
}

export type AgentEvidenceKind = 'knowledgePoint' | 'archive' | 'note' | 'studyCard' | 'mistake' | 'practice' | 'plan' | 'system'

export interface AgentEvidence {
  id: string
  kind: AgentEvidenceKind
  title: string
  detail: string
  sourceId?: string
  subjectId?: string
  chapterId?: string
  href?: string
  status: 'verified' | 'context' | 'needs-verification'
}

export interface AgentRecommendation {
  id: string
  label: string
  description: string
  intent: AgentIntent
  tool?: AgentToolName
  href?: string
}

export interface AgentSession {
  id: string
  title: string
  role: AgentRole
  createdAt: string
  updatedAt: string
}

export interface AgentMessage {
  id: string
  sessionId: string
  role: 'user' | 'agent' | 'system'
  content: string
  intent?: AgentIntent
  createdAt: string
}

export interface AgentActionDraft {
  id: string
  sessionId: string
  role: AgentRole
  intent: AgentIntent
  tool: AgentToolName
  title: string
  description: string
  payload: Record<string, unknown>
  evidence?: AgentEvidence[]
  status: 'draft' | 'applied' | 'discarded'
  lastError?: string
  retryCount?: number
  createdAt: string
  updatedAt: string
}

export interface AgentToolRun {
  id: string
  sessionId: string
  draftId?: string
  tool: AgentToolName
  status: 'success' | 'error'
  message: string
  createdAt: string
  sourceType?: 'agent' | 'exploreCapture'
  resultSummary?: string
}

export type AgentCaptureKind = 'note' | 'question' | 'mixed' | 'uncertain'
export type AgentCaptureStatus = 'queued' | 'analyzing' | 'classifying' | 'archived' | 'needs-review' | 'failed' | 'reverted'

export interface CaptureQuestionDraft {
  stem: string
  options?: string[]
  answer?: number
  explanation?: string
  difficulty?: Question['difficulty']
  frequency?: Question['frequency']
}

export interface CaptureAnalysisResult {
  kind: AgentCaptureKind
  title: string
  summary: string
  integratedNote?: string
  questions: CaptureQuestionDraft[]
  subjectId?: string
  chapterId?: string
  knowledgePointId?: string
  confidence: number
  reason?: string
}

export interface AgentCaptureJob {
  id: string
  sessionId: string
  sourceUrl: string
  rawText: string
  status: AgentCaptureStatus
  analysis?: CaptureAnalysisResult
  noteId?: string
  questionSetId?: string
  createdQuestionIds: string[]
  createdQuestionSet?: boolean
  draftId?: string
  runId?: string
  error?: string
  createdAt: string
  updatedAt: string
  undoExpiresAt?: string
  revertedAt?: string
}

export interface AgentRun {
  id: string
  sessionId: string
  input: string
  intent: AgentIntent
  contextSummary: string
  evidence: AgentEvidence[]
  draftIds: string[]
  status: AgentRunStatus | 'completed' | 'failed'
  phaseHistory?: AgentRunPhase[]
  recommendationIds?: string[]
  toolNames?: AgentToolName[]
  localFallback?: boolean
  createdAt: string
  completedAt?: string
  failureReason?: string
}

export interface AgentReply {
  message: string
  intent: AgentIntent
  recommendations: AgentRecommendation[]
  actionDrafts: AgentActionDraft[]
  followUpQuestions: string[]
  localFallback?: boolean
  fallbackReason?: string
}

export interface DailySummary {
  date: string
  minutes: number
  questions: number
  correct: number
  tasks: number
}

// ── Phase A: 统一证据层 ──

/** 学习证据：记录每条知识/资产的来源、可信度 */
export interface LearningEvidence {
  id: string
  kind: 'user_material' | 'builtin_content' | 'model_inference' | 'practice_result'
  title: string
  summary: string
  sourceAssetType?: 'note' | 'studyCard' | 'questionSet' | 'reciteItem' | 'archiveItem' | 'mistake'
  sourceAssetId?: string
  subjectId?: string
  chapterId?: string
  knowledgePointId?: string
  confidence: number
  createdBy: 'agent' | 'user' | 'system'
  createdAt: string
}

/** 资产关联：双向关联两个学习资产 */
export interface LearningAssetLink {
  id: string
  sourceType: 'note' | 'studyCard' | 'questionSet' | 'reciteItem' | 'archiveItem' | 'mistake'
  sourceId: string
  targetType: 'note' | 'studyCard' | 'questionSet' | 'reciteItem' | 'archiveItem' | 'mistake'
  targetId: string
  relation: 'derived_from' | 'references' | 'practice_for' | 'recite_of'
  createdAt: string
}

/** 工具执行记录：统一记录每一次 Agent 工具调用的完整审计链 */
export interface ToolExecution {
  id: string
  toolName: AgentToolName
  draftId?: string
  sessionId: string
  status: 'success' | 'error' | 'rolled_back'
  input: string
  resultSummary: string
  assetIds: string[]
  evidenceIds: string[]
  errorMessage?: string
  startedAt: string
  completedAt: string
}
export interface StudyDataChange {
  domain: 'agent' | 'card' | 'note' | 'question' | 'recite' | 'plan' | 'classification'
  assetIds: string[]
}

export interface ToolMutationEntry {
  store: string
  value: Record<string, unknown>
}

export interface ToolMutationPlan {
  puts: ToolMutationEntry[]
  message: string
  assetIds: string[]
  changes: StudyDataChange[]
  links?: LearningAssetLink[]
  nextState?: StorageState
}

export interface ToolExecutionResult {
  execution: ToolExecution
  message: string
  evidenceIds: string[]
  assetIds: string[]
}


