---
name: codebase-auditor
description: Scans the codebase for technical debt and architectural improvements. Use when the user asks for a codebase audit or next steps.
---

# Codebase Auditor

When the user asks for next improvements, perform the following:

1. Map the current directory structure and read the core service files.
2. Identify instances of code duplication, missing tests, and outdated patterns.
3. Output a structured markdown checklist of technical debt.
4. Suggest 3-5 highly actionable next steps to improve the health of the repository, ordered by highest impact.
