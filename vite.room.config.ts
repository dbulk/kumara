import { defineConfig } from 'vite';

// room.js, for a server to run. It's built by itself, so that it's one file with nothing to load.
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'src/room.ts', formats: ['es'], fileName: () => 'room.js' }
  }
});
