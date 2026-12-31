import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base '/rankd/' so the build works at https://antoniocollesei.github.io/rankd/
export default defineConfig({
  plugins: [react()],
  base: '/rankd/',
})