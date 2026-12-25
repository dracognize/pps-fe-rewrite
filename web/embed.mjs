// Derive the resource list after Vite has hashed its outputs. Changes to assets
// need only one build step, even when a new file appears or a filename changes.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { extname, sep } from 'node:path'

const formats = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png'
}
const files = []
const definitions = []
for (const [i, path] of (await readdir('dist', {recursive:true, withFileTypes:true})).entries()) {
  if (!path.isFile()) continue
  const key = (path.parentPath + '/' + path.name).split(sep).join('/').slice(4)
  const mime = formats[extname(key)]
  if (!mime || !/^\/[a-zA-Z0-9_./-]+$/.test(key)) throw Error('Unsupported asset ' + key)
  const bytes = await readFile('dist' + key)
  const rows = []
  for (let offset = 0; offset < bytes.length; offset += 80) {
    rows.push(bytes.subarray(offset, offset + 80).join(','))
  }
  definitions.push('static constexpr std::uint8_t file' + i + '[] = {\n' + rows.join(',\n') + '\n};')
  files.push('{"' + key + '", {saucer::stash::view(file' + i + '), "' + mime + '"}}')
}
await writeFile(process.argv[2], [
  '#include <saucer/webview.hpp>', 'namespace pps {', ...definitions,
  'void embed_assets(saucer::webview& view) {', 'view.embed({', files.join(',\n'), '});', '}', '}'
].join('\n'))
