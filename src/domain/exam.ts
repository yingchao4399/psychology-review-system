import type { ExamCode, ProgramType } from '../types'

export function defaultExamCode(programType: ProgramType): ExamCode {
  return programType === '专硕' ? '347' : '312'
}

export function normalizeExamCode(value: unknown, programType: ProgramType): ExamCode {
  return value === '312' || value === '347' || value === 'custom' ? value : defaultExamCode(programType)
}

export function examCodeLabel(examCode: ExamCode, customExamCode?: string): string {
  return examCode === 'custom' ? (customExamCode?.trim() || '自定义') : examCode
}

export function trackLabel(programType: ProgramType, examCode: ExamCode, customExamCode?: string): string {
  return `${programType} · ${examCodeLabel(examCode, customExamCode)}`
}
