import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Inlines built JS and CSS bundles directly into dist/index.html, dist/ClassExam.html,
      // and a standalone ClassExam.html at the repository root (1 single HTML file).
      {
        name: 'inline-single-file-html',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const indexHtmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexHtmlPath)) {
            return;
          }

          let html = fs.readFileSync(indexHtmlPath, 'utf-8');
          const filesToDelete = new Set<string>();
          const inlinedScripts: string[] = [];

          const resolveLocalAsset = (href: string): string | null => {
            if (/^https?:\/\//i.test(href) || href.startsWith('data:')) {
              return null;
            }
            const cleanRel = href.replace(/^\//, '').split('?')[0].split('#')[0];
            const absPath = path.join(distDir, cleanRel);
            return fs.existsSync(absPath) ? absPath : null;
          };

          // Remove modulepreload hints for chunks that will be inlined
          html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '');

          // Inline local stylesheets
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>|<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*>/gi,
            (match, href1?: string, href2?: string) => {
              const href = href1 || href2;
              if (!href) return match;
              const absPath = resolveLocalAsset(href);
              if (!absPath) return match;
              const css = fs
                .readFileSync(absPath, 'utf-8')
                .replace(/<\/style/gi, '<\\/style');
              filesToDelete.add(absPath);
              return `<style>${css}</style>`;
            }
          );

          // Extract local scripts from <head> and inline them as classic scripts right before </body>
          // so opening the standalone file directly via file:// works in every browser without ES-module CORS issues.
          html = html.replace(
            /<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
            (match, src?: string) => {
              if (!src) return match;
              const absPath = resolveLocalAsset(src);
              if (!absPath) return match;
              const js = fs
                .readFileSync(absPath, 'utf-8')
                .replace(/<\/script/gi, '<\\/script');
              filesToDelete.add(absPath);
              inlinedScripts.push(js);
              return '';
            }
          );

          if (inlinedScripts.length > 0) {
            const scriptTags = inlinedScripts
              .map(
                (js, idx) =>
                  `<script${idx === 0 ? ' data-classexam-bundle="true"' : ''}>${js}</script>`
              )
              .join('\n');
            const bodyCloseIdx = html.lastIndexOf('</body>');
            if (bodyCloseIdx !== -1) {
              html =
                html.slice(0, bodyCloseIdx) +
                `${scriptTags}\n` +
                html.slice(bodyCloseIdx);
            } else {
              html += `\n${scriptTags}`;
            }
          }

          fs.writeFileSync(indexHtmlPath, html, 'utf-8');
          fs.writeFileSync(path.join(distDir, 'ClassExam.html'), html, 'utf-8');
          fs.writeFileSync(path.resolve(__dirname, 'ClassExam.html'), html, 'utf-8');

          for (const filePath of filesToDelete) {
            if (fs.existsSync(filePath)) {
              fs.rmSync(filePath, {force: true});
            }
          }
          const assetsDir = path.join(distDir, 'assets');
          if (fs.existsSync(assetsDir) && fs.readdirSync(assetsDir).length === 0) {
            fs.rmdirSync(assetsDir);
          }
        },
      },
      // Serves the compiled standalone ClassExam.html during local development
      {
        name: 'serve-single-file-html',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/ClassExam.html', (_req, res, next) => {
            const candidates = [
              path.resolve(__dirname, 'ClassExam.html'),
              path.resolve(__dirname, 'dist', 'ClassExam.html'),
              path.resolve(__dirname, 'dist', 'index.html'),
            ];
            const singleHtmlPath = candidates.find((p) => fs.existsSync(p));
            if (!singleHtmlPath) {
              next();
              return;
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            fs.createReadStream(singleHtmlPath).pipe(res);
          });
        },
      },
    ],
    build: {
      minify: true,
      cssCodeSplit: false,
      assetsInlineLimit: 100_000_000,
      rollupOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
