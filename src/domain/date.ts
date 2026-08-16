export function localDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const value = new Date(year, month - 1, day)
  value.setDate(value.getDate() + days)
  return localDate(value)
}

export function formatChineseDate(date: string, withYear = false): string {
  const [year, month, day] = date.split('-').map(Number)
  const value = new Date(year, month - 1, day)
  const weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][value.getDay()]
  return `${withYear ? `${year} 年 ` : ''}${month} 月 ${day} 日，${weekday}`
}

export function daysUntil(target: string, from = localDate()): number {
  const parse = (value: string) => {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day).getTime()
  }
  return Math.max(0, Math.ceil((parse(target) - parse(from)) / 86_400_000))
}

export function lastSevenDays(today = localDate()): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
}
