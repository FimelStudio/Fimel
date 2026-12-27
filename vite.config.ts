import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
const {projects} = JSON.parse(readFileSync('public/works/catalogue.json','utf8')) as {projects:{image:string}[]}

// https://vite.dev/config/
export default defineConfig({
  // 如果你的 GitHub 仓库不是根目录，需要配置 base，例如仓库名叫 Fimel，就填 '/Fimel/'
  // 如果你有自定义域名或者是在 [你的名字].github.io 根目录，这里请保持为 '/'
  // Cloudflare uses the domain root; GitHub Pages supplies its project path during CI.
  base: process.env.VITE_BASE_PATH || '/',
  // The live-catalogue test server deliberately uses a different API and port.
  cacheDir: process.env.FIMEL_REMOTE_TEST === '1' ? 'node_modules/.vite-catalogue-test' : undefined,
  plugins: [react()],
  define: {
    __FIMEL_COVERS__: JSON.stringify(projects.map(p=>p.image).filter(path=>/^assets\/images\/works\/[a-z0-9-]+\/cover\.(png|jpe?g|webp)$/i.test(path))),
    __FIMEL_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0,10)),
  },
  build: {
    chunkSizeWarningLimit: 1000,
    // Use automatic splitting with the lazy route boundaries in App.tsx.
    // Recursive manual vendor groups had moved React's scheduler into the 3D
    // chunk, making every route load Three.js even when it contained no canvas.
  },
})
