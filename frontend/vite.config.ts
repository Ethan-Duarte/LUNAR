import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const portable = mode === 'portable'
  return {
    base: './',
    plugins: [react()],
    server: { proxy: { '/api': process.env.LUNAR_ATLAS_API ?? 'http://127.0.0.1:5195' } },
    // Local files cannot rely on module fetch, CORS or a Python web service.
    define: mode === 'github' ? {
      'import.meta.env.VITE_LUNAR_STATIC': JSON.stringify('true'),
      'import.meta.env.VITE_LUNAR_FULL_URL': JSON.stringify(process.env.LUNAR_FULL_URL ?? ''),
    } : portable ? { 'import.meta.env.VITE_LUNAR_STATIC': JSON.stringify('true') } : {},
    build: portable ? {
      outDir: 'portable-build',
      copyPublicDir: false,
      modulePreload: false,
      assetsInlineLimit: 2_000_000,
      rolldownOptions: { output: { codeSplitting: false } },
    } : {},
  }
})
