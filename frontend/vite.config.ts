import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ out: 'build' }),
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
      },
    }),
  ],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3002',
    },
  },
  preview: {
    proxy: {
      '/api': 'http://127.0.0.1:3002',
    },
  },
});
