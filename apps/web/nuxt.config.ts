import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootPkg = require('../../package.json') as { version?: string };

function resolveBuildCommit(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  }
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

const rawVersion = (process.env.NUXT_PUBLIC_APP_VERSION || rootPkg.version || '0.1.1-alpha').trim();
const resolvedVersionTag = rawVersion.startsWith('v') ? rawVersion : `v${rawVersion}`;
const resolvedCommitSha = resolveBuildCommit();

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  vite: {
    server: {
      allowedHosts: ['.lhr.life', '.pinggy.link', '.pinggy.io', '.trycloudflare.com', '.loca.lt', 'localhost'],
    },
  },

  modules: ['@nuxtjs/tailwindcss', '@nuxtjs/color-mode', '@pinia/nuxt', '@nuxt/icon'],

  icon: {
    localApiEndpoint: '/_nuxt_icon',
    serverBundle: {
      collections: ['lucide'],
    },
    clientBundle: {
      scan: true,
      sizeLimitKb: 512,
    },
  },

  css: ['~/assets/css/main.css'],

  colorMode: {
    classSuffix: '',
    preference: 'light',
    fallback: 'light',
  },

  routeRules: {
    '/app/**': { ssr: false },
    '/portal/**': { ssr: false },
    '/api/**': { proxy: `${process.env.INTERNAL_API_URL || 'http://localhost:3040'}/**` },
  },

  runtimeConfig: {
    public: {
      appVersion: resolvedVersionTag,
      appCommit: resolvedCommitSha,
      apiUrl: process.env.NUXT_PUBLIC_API_URL || '/api',
      wsUrl: process.env.NUXT_PUBLIC_WS_URL || 'ws://localhost:3040',
      showDemoAccounts:
        process.env.NUXT_PUBLIC_SHOW_DEMO_ACCOUNTS === 'true' ||
        process.env.NODE_ENV !== 'production',
    },
  },

  app: {
    head: {
      title: 'CondominioSystems — Gestión y Control de Condominios',
      htmlAttrs: { lang: 'es' },
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Red+Hat+Mono:wght@400;500;600&family=Wix+Madefor+Display:wght@600;700&display=swap',
        },
      ],
    },
  },
});
