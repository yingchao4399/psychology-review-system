const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const node = process.execPath
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const serverFile = path.join(root, 'server', 'index.mjs')

// PowerShell 5 may write UTF-8 JSON with a BOM. Vite's PostCSS config
// discovery parses package.json directly and rejects that leading marker.
// Normalize only the small, known set of root JSON config files before boot.
const jsonConfigFiles = [
  'package.json',
  'tsconfig.json',
  'tsconfig.app.json',
  'tsconfig.node.json',
]

for (const fileName of jsonConfigFiles) {
  const filePath = path.join(root, fileName)
  if (!fs.existsSync(filePath)) continue
  const content = fs.readFileSync(filePath)
  const hasUtf8Bom =
    content.length >= 3 &&
    content[0] === 0xef &&
    content[1] === 0xbb &&
    content[2] === 0xbf
  if (!hasUtf8Bom) continue
  fs.writeFileSync(filePath, content.subarray(3))
  console.warn(`[startup] removed UTF-8 BOM from ${fileName}`)
}

const children = [
  spawn(node, [serverFile], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT || '8787' } }),
  spawn(node, [viteBin, '--host', '127.0.0.1', '--port', '5173'], { cwd: root, stdio: 'inherit' }),
]

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exit(code)
}

for (const child of children) {
  child.on('exit', (code) => {
    if (code && code !== 0) shutdown(code)
  })
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

console.log('心研计划已启动：前端 http://127.0.0.1:5173/ ，后端 http://127.0.0.1:8787/')
