# Personal Portfolio Website

A modern, fast personal portfolio built with **React**, **TypeScript**, and **Vite**. Deployed to GitHub Pages with automatic security updates via Dependabot.

## ✨ Features

- ⚡ **Lightning-fast** - Vite dev server with instant HMR
- 🎨 **Material Design UI** - Built with Material-UI
- 📱 **Fully responsive** - Mobile-first design
- 🔒 **Type-safe** - Full TypeScript support
- 🚀 **Automated deployments** - GitHub Actions CI/CD
- 📦 **Security compliant** - Automatic dependency updates

## 🚀 Quick Start

### Prerequisites
- Node 24+ (Vite requirement)
- npm 9+

### Setup & Development

```bash
# Install dependencies
npm install

# Start development server (http://localhost:3000)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## 📋 Available Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start dev server with HMR |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |
| `npm run check` | Lint, unit tests, type check and build |
| `npm test` | Run the unit tests |
| `npm run smoke` | Run the browser tests against the build |
| `npm run deploy` | Publish to GitHub Pages from your own machine |

## 🏗️ Tech Stack

Versions are in `package.json`.

- **React** - UI library
- **React Router** - Client-side routing
- **Material-UI** - UI components (Emotion-based styling)
- **react-globe.gl** and **three.js** - The travel globe
- **TypeScript** - Type safety
- **Vite** - Build tool & dev server
- **Vitest** and **Playwright** - Unit and browser tests
- **GitHub Pages** - Hosting
- **GitHub Actions** - CI/CD

## 🌐 Deployment

### Automatic (via GitHub Actions)
Push to `development` branch → GitHub Actions builds → a separate job publishes to `main` → Live on GitHub Pages

The publish job needs the `DEPLOY_KEY` secret. To set it up or replace it, follow [the deploy token runbook](docs/runbooks/deploy-key.md).

### Manual
```bash
npm run deploy
```

### Note on Routing
- Each page has its own static HTML, so link previews work
- 404.html handles unknown paths
- Works seamlessly with React Router

## 📁 Project Structure

```
src/
  containers/     # Page components
  components/     # Reusable UI components
  assets/         # Images, data, theme
  main.tsx        # Entry point
public/           # Static files (icons, PDFs, manifest)
e2e/              # Browser tests
scripts/          # Build, check, merge and deployment tooling
docs/             # Process, decisions, runbooks, roadmap
```

## 🔒 Security & Updates

This project uses **Vite** instead of Create React App, enabling:
- ✅ Automatic dependency updates via Dependabot
- ✅ Zero version conflicts
- ✅ Always-current security patches
- ✅ No blocked updates

## 🛠️ Development

How a change goes from request to live site is in [docs/sdlc.md](docs/sdlc.md). Rules for Claude sessions are in [CLAUDE.md](CLAUDE.md).

### Type Checking
```bash
npx tsc --noEmit
```

## 📦 Build Output

- Output directory: `build/`
- 404.html automatically created for GitHub Pages routing
- Static assets (PDFs, icons, manifest) copied automatically

## 🔄 Recent Migrations

### MUI 7 → 9 (August 2026)
- Updated Material-UI from v7 to v9 (MUI skipped a public v8 release for `@mui/material`)
- `@mui/lab` pinned to an exact beta version — no stable v9 release existed at the time
- Migrated `page-menu.tsx`'s `Tabs` from the deprecated `TabIndicatorProps` prop to `slotProps.indicator`
- Verified `Tab` + React Router `Link` composition does not require the new `nativeButton` prop, since `Link` renders a native `<a>`

### MUI 6 → 7 (March 2026)
- Updated Material-UI from v6 to v7
- Upgraded to React 19 for improved performance
- All components verified and working with latest MUI v7

### MUI 5 → 6 (December 2025)
- Updated Material-UI from v5 to v6 with Material Design 3
- Replaced deprecated `react-sticky` with native CSS `position: sticky`
- Replaced `react-visibility-sensor` with Intersection Observer API
- Fixed MUI v6 compatibility issues (removed deprecated `button` prop from ListItem)
- Maintained backward compatibility with existing `makeStyles` API
- All components remain functional without breaking changes

## 🚀 Performance

- The home and journey pages load about 590 KB of script (184 KB gzipped)
- The travel page loads a further 1.9 MB (519 KB gzipped) for the globe
- Smoke tests cap what the home page downloads
