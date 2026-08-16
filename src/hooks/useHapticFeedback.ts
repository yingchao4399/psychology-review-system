export type HapticKind = 'success' | 'warning' | 'error' | 'selection'

const patterns: Record<HapticKind, number | number[]> = {
  success: 18,
  warning: [16, 28, 16],
  error: [28, 34, 28],
  selection: 10,
}

export function useHapticFeedback() {
  return (kind: HapticKind = 'selection') => {
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    navigator.vibrate?.(patterns[kind])
  }
}