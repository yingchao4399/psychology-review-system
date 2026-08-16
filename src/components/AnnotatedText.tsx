import type { TermEntry } from '../types'
import type { ReactNode } from 'react'
import { annotateTerms } from '../domain/terms'

export function AnnotatedText({ text, entries, onTerm, className = '' }: { text: string; entries: TermEntry[]; onTerm: (term: TermEntry) => void; className?: string }) {
  const annotations = annotateTerms(text, entries)
  if (!annotations.length) return <p className={className}>{text}</p>
  const parts: ReactNode[] = []
  let cursor = 0
  for (const annotation of annotations) {
    if (annotation.start > cursor) parts.push(<span key={`text-${cursor}`}>{text.slice(cursor, annotation.start)}</span>)
    parts.push(<button type="button" className="term-chip-inline" key={`${annotation.term.id}-${annotation.start}`} onClick={() => onTerm(annotation.term)}>{annotation.text}</button>)
    cursor = annotation.end
  }
  if (cursor < text.length) parts.push(<span key={`text-${cursor}`}>{text.slice(cursor)}</span>)
  return <p className={className}>{parts}</p>
}
