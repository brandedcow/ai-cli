# Code Quality Automation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire up ESLint, Prettier, Husky (pre-commit + pre-push), lint-staged, and GitHub Actions CI so all quality checks run automatically on commit, push, and PR.

**Architecture:** Install and configure ESLint (flat config) + Prettier for static analysis and formatting; Husky manages two git hooks — pre-commit runs lint-staged (fast, staged-files-only), pre-push runs the full type check + test suite; GitHub Actions enforces the same checks on every push and PR.

**Tech Stack:** ESLint 10 (flat config), @typescript-eslint 8, Prettier 3, Husky 9, lint-staged 16, GitHub Actions, Vitest, TypeScript

---

## File Map

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `.prettierrc` | Prettier formatting rules |
| Create | `.prettierignore` | Exclude dist/ from formatting |
| Create | `eslint.config.js` | ESLint flat config with TS + React rules |
| Create | `.husky/pre-commit` | Runs lint-staged on staged files |
| Create | `.husky/pre-push` | Runs tsc + vitest --coverage |
| Create | `.github/workflows/ci.yml` | CI: typecheck → lint → format → test |
| Modify | `package.json` | Add prepare script, lint-staged config, new devDependencies |

---

### Task 1: Install Prettier and add config

**Files:**
- Create: `.prettierrc`
- Create: `.prettierignore`
- Modify: `package.json`

- [ ] **Step 1: Install Prettier**

```bash
npm install --save-dev prettier
```

Expected output: `added 1 package`

- [ ] **Step 2: Create `.prettierrc`**

```json
{
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5"
}
```

- [ ] **Step 3: Create `.prettierignore`**

```
dist/
node_modules/
```

- [ ] **Step 4: Add format scripts to `package.json`**

In the `"scripts"` section add:

```json
"format": "prettier --write \"src/**/*.{ts,tsx}\"",
"format:check": "prettier --check \"src/**/*.{ts,tsx}\""
```

- [ ] **Step 5: Verify Prettier works**

```bash
npm run format:check
```

Expected: exits 0 (or lists files needing formatting — that's fine, it means it works).

- [ ] **Step 6: Commit**

```bash
git add .prettierrc .prettierignore package.json package-lock.json
git commit -m "chore: add prettier config"
```

---

### Task 2: Install ESLint and add flat config

**Files:**
- Create: `eslint.config.js`
- Modify: `package.json`

- [ ] **Step 1: Install ESLint and TypeScript plugin**

```bash
npm install --save-dev eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin
```

Expected output: `added N packages`

- [ ] **Step 2: Create `eslint.config.js`**

```js
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';

export default [
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
    },
    rules: {
      ...tseslint.configs.recommended.rules,
    },
  },
];
```

- [ ] **Step 3: Add lint scripts to `package.json`**

In the `"scripts"` section add:

```json
"lint": "eslint src",
"lint:fix": "eslint src --fix"
```

- [ ] **Step 4: Run lint and review output**

```bash
npm run lint
```

Expected: may show existing warnings/errors. Note them — do NOT fix them in this task. This task is just wiring up the tool.

- [ ] **Step 5: Commit**

```bash
git add eslint.config.js package.json package-lock.json
git commit -m "chore: add eslint flat config with typescript-eslint"
```

---

### Task 3: Fix ESLint errors in existing code

**Files:**
- Modify: any `src/**/*.ts` or `src/**/*.tsx` files with ESLint errors

- [ ] **Step 1: Run lint with auto-fix**

```bash
npm run lint:fix
```

- [ ] **Step 2: Check remaining errors**

```bash
npm run lint
```

Review remaining errors. For each one, either:
- Fix manually (e.g. remove unused vars, add missing types)
- Or add a targeted disable comment if the rule is genuinely inapplicable (e.g. `// eslint-disable-next-line @typescript-eslint/no-explicit-any`)

Do NOT disable entire files or add global rule overrides — fix or disable line by line.

- [ ] **Step 3: Verify lint passes cleanly**

```bash
npm run lint
```

Expected: exits 0 with no errors.

- [ ] **Step 4: Verify tests still pass**

```bash
npm run test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add -u
git commit -m "fix: resolve eslint errors in existing codebase"
```

---

### Task 4: Install Husky and wire pre-commit hook

**Files:**
- Modify: `package.json` (prepare script + lint-staged config)
- Create: `.husky/pre-commit`

- [ ] **Step 1: Install Husky and lint-staged**

```bash
npm install --save-dev husky lint-staged
```

- [ ] **Step 2: Initialize Husky**

```bash
npx husky init
```

Expected: creates `.husky/pre-commit` with a default `npm test` line.

- [ ] **Step 3: Add `prepare` script to `package.json`**

The `husky init` command adds this automatically. Verify it exists in `package.json` scripts:

```json
"prepare": "husky"
```

If missing, add it manually.

- [ ] **Step 4: Add `lint-staged` config to `package.json`**

Add this top-level key to `package.json`:

```json
"lint-staged": {
  "*.{ts,tsx}": [
    "prettier --write",
    "eslint --fix"
  ]
}
```

- [ ] **Step 5: Replace `.husky/pre-commit` content**

```bash
npx lint-staged
```

The file `.husky/pre-commit` should contain exactly this one line (replace whatever `husky init` put there).

- [ ] **Step 6: Test pre-commit hook manually**

```bash
git add src/index.ts
git commit -m "test: verify pre-commit hook runs"
```

Expected: lint-staged runs Prettier + ESLint on staged files, then commit succeeds.

If the test commit is not meaningful, amend or drop it:

```bash
git reset HEAD~1
```

- [ ] **Step 7: Commit the hook setup**

```bash
git add .husky/pre-commit package.json package-lock.json
git commit -m "chore: add husky pre-commit hook with lint-staged"
```

---

### Task 5: Wire pre-push hook

**Files:**
- Create: `.husky/pre-push`

- [ ] **Step 1: Create `.husky/pre-push`**

```bash
tsc --noEmit && npm run test -- --coverage
```

The file `.husky/pre-push` should contain exactly this one line.

- [ ] **Step 2: Make it executable**

```bash
chmod +x .husky/pre-push
```

- [ ] **Step 3: Test the hook manually**

```bash
git push --dry-run 2>&1 || true
```

Or trigger it directly:

```bash
bash .husky/pre-push
```

Expected: tsc reports no errors, all tests pass with coverage above thresholds.

- [ ] **Step 4: Commit**

```bash
git add .husky/pre-push
git commit -m "chore: add husky pre-push hook for typecheck and tests"
```

---

### Task 6: Add GitHub Actions CI workflow

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: ['**']
  pull_request:
    branches: [main]

jobs:
  typecheck:
    name: Type Check
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npx tsc --noEmit

  lint:
    name: Lint
    runs-on: ubuntu-latest
    needs: typecheck
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint

  format:
    name: Format Check
    runs-on: ubuntu-latest
    needs: typecheck
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run format:check

  test:
    name: Test
    runs-on: ubuntu-latest
    needs: [lint, format]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run test:coverage
```

- [ ] **Step 2: Verify YAML is valid**

```bash
npx js-yaml .github/workflows/ci.yml
```

Expected: prints the parsed object with no errors.

- [ ] **Step 3: Commit and push to trigger CI**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add github actions workflow for typecheck, lint, format, and tests"
git push
```

- [ ] **Step 4: Verify CI passes**

Open the GitHub Actions tab for the repo and confirm all 4 jobs pass (typecheck → lint + format → test).

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Task |
|-----------------|------|
| ESLint (@typescript-eslint, recommended rules, ignores dist/) | Task 2 |
| Prettier (singleQuote, tabWidth 2, trailingComma es5, ignore dist/) | Task 1 |
| Fix existing lint errors before hooks go live | Task 3 |
| Husky pre-commit via lint-staged (prettier + eslint --fix on staged files) | Task 4 |
| Husky pre-push (tsc + vitest --coverage) | Task 5 |
| `prepare` script for zero-friction dev onboarding | Task 4 |
| GitHub Actions: push to any branch + PR to main | Task 6 |
| CI jobs sequential with fail-fast (needs:) | Task 6 |
| Coverage thresholds enforced in CI | Task 6 (vitest --coverage reads vitest.config.ts thresholds) |

All spec requirements covered.

**Placeholder scan:** None found.

**Type consistency:** No shared types across tasks — each task is self-contained config/tooling.
