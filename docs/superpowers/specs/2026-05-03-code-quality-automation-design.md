# Code Quality Automation Design

**Date:** 2026-05-03  
**Status:** Approved

## Problem

Checks (type check, tests, lint, format) run only when a developer manually remembers to run them. No automation prevents regressions from landing in main.

## Goals

- Automate all quality checks locally (pre-commit, pre-push)
- Enforce same checks in CI on every push and PR
- Zero manual setup for new developers (`npm install` is sufficient)

## Architecture

### Local Hooks — Husky + lint-staged

**Tooling:**
- `husky` — manages git hooks, installed automatically via `prepare` npm script
- `lint-staged` — runs checks on staged files only (fast pre-commit)

**pre-commit hook** (staged `.ts`/`.tsx` files via lint-staged):
1. `prettier --write` — format in place
2. `eslint --fix` — lint and auto-fix

**pre-push hook** (full project):
1. `tsc --noEmit` — type check
2. `vitest run --coverage` — tests + coverage thresholds

**Developer onboarding:** `npm install` triggers `prepare` → `husky` → hooks are active. No manual steps.

### CI — GitHub Actions

**File:** `.github/workflows/ci.yml`

**Triggers:**
- Push to any branch
- Pull request targeting `main`

**Jobs (sequential, fail-fast):**

| Job | Command |
|-----|---------|
| `typecheck` | `tsc --noEmit` |
| `lint` | `eslint .` |
| `format` | `prettier --check .` |
| `test` | `vitest run --coverage` |

**Environment:** Node 20.x, dependencies cached via `actions/setup-node`.

### ESLint Config (`eslint.config.js` flat config)

- Parser: `@typescript-eslint/parser`
- Plugin: `@typescript-eslint/eslint-plugin`
- Ruleset: `recommended`
- Ignores: `dist/`, `node_modules/`

### Prettier Config (`.prettierrc`)

```json
{
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5"
}
```

`.prettierignore` excludes `dist/`.

### lint-staged Config (in `package.json`)

```json
"lint-staged": {
  "*.{ts,tsx}": ["prettier --write", "eslint --fix"]
}
```

## New Dev Dependencies

| Package | Purpose |
|---------|---------|
| `husky` | Git hook manager |
| `lint-staged` | Staged-file runner |
| `eslint` | Linter |
| `@typescript-eslint/parser` | TS parser for ESLint |
| `@typescript-eslint/eslint-plugin` | TS-aware lint rules |
| `eslint-plugin-react` | React rules (for `.tsx`) |
| `prettier` | Formatter |

## Coverage Thresholds

Existing thresholds enforced in both local pre-push and CI:
- Statements: 72%
- Branches: 67%
- Functions: 68%
- Lines: 75%

## Data Flow

```
git commit
  └─ pre-commit (lint-staged)
       ├─ prettier --write *.{ts,tsx}
       └─ eslint --fix *.{ts,tsx}

git push
  └─ pre-push
       ├─ tsc --noEmit
       └─ vitest run --coverage

GitHub push/PR
  └─ ci.yml
       ├─ typecheck
       ├─ lint
       ├─ format
       └─ test (with coverage)
```

## Out of Scope

- Automated dependency audits
- Bundle size checks
- Performance benchmarks
