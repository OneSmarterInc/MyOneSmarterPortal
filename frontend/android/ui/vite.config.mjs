import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins:[react(),tailwind(),{name:'android-entry',transformIndexHtml:{
    order:'pre', handler:html=>html.replace('/src/main.jsx','/android/ui/main.jsx')
  }}],
  build:{outDir:'dist-android'}
})
