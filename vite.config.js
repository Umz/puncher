import { defineConfig } from 'vite';

export default defineConfig({
    // Relative URLs so the build works from any folder (portals serve HTML
    // games from a subdirectory, where '/assets/...' would 404).
    base: './',
    server: {
        host: '0.0.0.0',
        port: 3000,
        strictPort: true
    }
});
