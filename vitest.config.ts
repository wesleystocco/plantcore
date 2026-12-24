import { defineConfig } from 'vitest/config'

// Separado do vite.config.ts, que aponta para a pasta web.
export default defineConfig({ test: { include: ['testes/**/*.test.ts'] } })
