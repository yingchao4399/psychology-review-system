const suspiciousFragments = [
  '\u701b\uFE42\u4F3F', '\u9352\u70B0\uE15B', '\u6F6D\u5DB2\u6D0F', '\u7B2C\u72B2\u6D4A',
  '\u93BA\u2533\u7D37', '\u93C2\u53D8\u6D4A', '\u6D93\u5D43\u7D37', '\u9422\u3128\u6D0F',
  '\u7ECC\u621E\u6D0F', '\u68F0\u6A19\u6D0F', '\u7487\u30E5\u6D0F', '\u93CA\u70B0\u6D0F',
]

export function scanTextIntegrity(text: string) {
  const issues: string[] = []
  if (text.includes('\uFFFD')) issues.push('replacement-character')
  if (/\?{3,}/.test(text)) issues.push('repeated-question-marks')
  if (suspiciousFragments.some((fragment) => text.includes(fragment))) issues.push('mojibake')
  return issues
}