import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the app works at any address, e.g. username.github.io/strawbunny/
export default defineConfig({
  base: './',
  plugins: [react()],
})
