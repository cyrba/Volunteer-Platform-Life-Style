import { copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import Footer from './src/components/layout/Footer.jsx';
import Header from './src/components/layout/Header.jsx';

const PAGE_BY_FILE = {
    'admin.html': 'admin',
    'events.html': 'events',
    'index.html': 'home',
    'lk.html': 'lk',
};

const PAGE_PATHS = {
    admin: '/admin/',
    events: '/events/',
    home: '/',
    lk: '/lk/',
};

const SITE_ORIGIN = (
    process.env.SITE_ORIGIN ||
    process.env.VITE_SITE_ORIGIN ||
    'https://voltpu.ru'
).replace(/\/+$/, '');

function getPageName(filename = '') {
    const file = (filename || '').split(/[\\/]/).pop();
    return PAGE_BY_FILE[file] ?? 'home';
}

function buildSharedHead(page) {
    const canonicalUrl = `${SITE_ORIGIN}${PAGE_PATHS[page] ?? '/'}`;

    return `    <link rel="canonical" href="${canonicalUrl}">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
    <script>
        (function () {
            try {
                var cleanPaths = {
                    '/index.html': '/',
                    '/events.html': '/events/',
                    '/lk.html': '/lk/',
                    '/admin.html': '/admin/'
                };
                var cleanPath = cleanPaths[window.location.pathname];
                if (!cleanPath) return;
                window.history.replaceState(
                    null,
                    '',
                    cleanPath + window.location.search + window.location.hash
                );
            } catch (error) {
                // history API может быть недоступен.
            }
        })();
    </script>`;
}

function sharedHead() {
    return {
        name: 'shared-head',
        transformIndexHtml: {
            order: 'post',
            handler(html, context) {
                const page = getPageName(context.filename || context.path);
                const head = buildSharedHead(page);

                return html.replace('</title>', `</title>\n${head}`);
            },
        },
    };
}

function prerenderLayout() {
    return {
        name: 'prerender-layout',
        transformIndexHtml: {
            order: 'post',
            handler(html, context) {
                const page = getPageName(context.filename || context.path);
                const header = renderToStaticMarkup(
                    React.createElement(Header, { page })
                );
                const footer = renderToStaticMarkup(
                    React.createElement(Footer)
                );

                return html
                    .replace(
                        '<div id="header-root"></div>',
                        `<div id="header-root">${header}</div>`
                    )
                    .replace(
                        '<div id="footer-root"></div>',
                        `<div id="footer-root">${footer}</div>`
                    );
            },
        },
    };
}

const CLEAN_PAGES = ['admin', 'events', 'lk'];

function cleanUrls() {
    const getPageMatch = url => {
        const [pathname, query] = (url || '').split('?');
        const match = /^\/?(admin|events|lk)\/?$/.exec(pathname || '');
        return { match, query };
    };

    return {
        name: 'clean-urls',
        configureServer(server) {
            server.middlewares.use((req, _res, next) => {
                const { match, query } = getPageMatch(req.url);
                if (match) {
                    req.url = `/${match[1]}.html${query ? `?${query}` : ''}`;
                }
                next();
            });
        },
        configurePreviewServer(server) {
            server.middlewares.use((req, _res, next) => {
                const { match, query } = getPageMatch(req.url);
                if (match) {
                    req.url = `/${match[1]}/index.html${query ? `?${query}` : ''}`;
                }
                next();
            });
        },
        closeBundle() {
            const distDir = resolve(import.meta.dirname, 'dist');

            for (const page of CLEAN_PAGES) {
                const pageDir = join(distDir, page);
                mkdirSync(pageDir, { recursive: true });
                copyFileSync(
                    join(distDir, `${page}.html`),
                    join(pageDir, 'index.html')
                );
            }
        },
    };
}

export default defineConfig({
    plugins: [
        react(),
        sharedHead(),
        prerenderLayout(),
        cleanUrls(),
        viteStaticCopy({
            targets: [
                {
                    src: 'images',
                    dest: '.',
                },
                {
                    src: 'fonts',
                    dest: '.',
                },
                {
                    src: 'sw.js',
                    dest: '.',
                },
            ],
        }),
    ],

    base: './',

    build: {
        rollupOptions: {
            input: {
                home: resolve(import.meta.dirname, 'index.html'),
                profile: resolve(import.meta.dirname, 'lk.html'),
                events: resolve(import.meta.dirname, 'events.html'),
                admin: resolve(import.meta.dirname, 'admin.html'),
            },
        },
    },
    server: {
        proxy: {
            '/uploads': {
                target: 'http://localhost:8080',
                changeOrigin: true,
            },
        },
    },
});
