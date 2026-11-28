import { defineConfig } from 'vite'

export default defineConfig({
  // Deployed under https://gemmaworks.web.id/glanceidr/ — assets must resolve
  // under that subpath (root-absolute /assets/... 404s there).
  base: '/glanceidr/',
  server: { host: true, port: 5173 },
  build: { target: 'esnext' },
})
