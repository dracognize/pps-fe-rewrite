import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Only used by the Vite development server. The packaged app calls Saucer directly.
function cliBridge(): Plugin {
  const cli = resolve(process.env.PPS_CLI || '../build/pps-cli')
  return {
    name: 'pps-cli-dev',
    configureServer(server) {
      server.middlewares.use('/api/solve', (req, res) => {
        if (
          req.method !== 'POST' ||
          req.headers['content-type'] !== 'application/json' ||
          req.headers.origin !== 'http://' + req.headers.host
        ) {
          res.writeHead(403).end()
          return
        }
        const chunks: Buffer[] = []
        let length = 0
        req.on('data', (chunk: Buffer) => {
          length += chunk.length
          if (length <= 65536) chunks.push(chunk)
        })
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json')
          if (length > 65536) return res.end(JSON.stringify({ error: 'Dữ liệu vượt quá 64 KiB.' }))
          const child = execFile(
            cli,
            { timeout: 10000, maxBuffer: 8 * 1024 * 1024 },
            (error, output) => {
              res.end(
                error
                  ? JSON.stringify({
                      error: 'Không chạy được pps-cli. Kiểm tra đường dẫn PPS_CLI.',
                    })
                  : output,
              )
            },
          )
          child.stdin?.on('error', () => {}) // execFile reports startup failures above.
          child.stdin?.end(Buffer.concat(chunks))
        })
      })
    },
  }
}
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), cliBridge()],
  build: {
    target: 'es2022',
    rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom/client'] } } },
  },
})
