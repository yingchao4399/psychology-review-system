const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const roots = ['src', 'server', 'scripts']
const extensions = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.json', '.md'])
const ignoredDirectories = new Set(['node_modules', 'dist', '.local', '.git'])
const ignoredFiles = new Set(['check-text-integrity.cjs'])

const mojibakeFragments = [
  '\u701b\uFE42\u4F3F',
  '\u9352\u70B0\uE15B',
  '\u6F6D\u5DB2\u6D0F',
  '\u7B2C\u72B2\u6D4A',
  '\u93BA\u2533\u7D37',
  '\u93C2\u53D8\u6D4A',
  '\u6D93\u5D43\u7D37',
  '\u9422\u3128\u6D0F',
  '\u7ECC\u621E\u6D0F',
  '\u68F0\u6A19\u6D0F',
  '\u7487\u30E5\u6D0F',
  '\u93CA\u70B0\u6D0F',
]

function scanTextIntegrity(text) {
  const issues = []
  if (text.includes('\uFFFD')) issues.push('包含 Unicode 替换字符')
  if (/\?{3,}/.test(text)) issues.push('包含三个以上连续问号')
  const fragment = mojibakeFragments.find((item) => text.includes(item))
  if (fragment) issues.push(`包含疑似乱码片段 ${JSON.stringify(fragment)}`)
  return issues
}

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(fullPath, files)
    else if (extensions.has(path.extname(entry.name)) && !ignoredFiles.has(entry.name)) files.push(fullPath)
  }
  return files
}

function main() {
  const failures = []
  for (const folder of roots) {
    const directory = path.join(root, folder)
    if (!fs.existsSync(directory)) continue
    for (const file of walk(directory)) {
      const issues = scanTextIntegrity(fs.readFileSync(file, 'utf8'))
      if (issues.length) failures.push(`${path.relative(root, file)}: ${issues.join('；')}`)
    }
  }
  if (failures.length) {
    console.error(['文本完整性检查失败：', ...failures.map((item) => `- ${item}`)].join('\n'))
    process.exitCode = 1
    return
  }
  console.log('文本完整性检查通过。')
}

if (require.main === module) main()

module.exports = { scanTextIntegrity }
