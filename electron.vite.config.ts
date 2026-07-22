import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { writeFileSync, mkdirSync } from 'fs'
import type { Plugin } from 'vite'

/**
 * Dev-only: lets the page POST a canvas capture to /__shot, saved to
 * .devshots/. Used for automated visual verification of the 3D scene.
 */
function devShotPlugin(): Plugin {
  return {
    name: 'dev-shot',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__shot', (req, res) => {
        let body = ''
        req.on('data', (d) => (body += d))
        req.on('end', () => {
          try {
            const b64 = body.replace(/^data:image\/\w+;base64,/, '')
            mkdirSync(resolve('.devshots'), { recursive: true })
            const file = resolve('.devshots', `shot-${Date.now()}.jpg`)
            writeFileSync(file, Buffer.from(b64, 'base64'))
            res.end(file)
          } catch (err) {
            res.statusCode = 500
            res.end(String(err))
          }
        })
      })
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: { '@shared': resolve('src/shared') }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: { '@shared': resolve('src/shared') }
    }
  },
  renderer: {
    // honor an externally assigned port (PORT env), fall back to vite default
    server: {
      port: Number(process.env.PORT) || 5173
    },
    plugins: [react(), devShotPlugin()],
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    }
  }
})
