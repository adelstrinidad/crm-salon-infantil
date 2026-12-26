
# Coding Standards

## Core Principles

- Never commit or push with `--no-verify`: it skips the pre-push test gate.
- We prefer simple, clean, maintainable solutions over clever or complex ones, even if the latter are more concise or performant. Readability and maintainability are primary concerns.

## Testing Requirements

- Tests cover the functionality being implemented.
- Read test and system output; a run passes only when its output is clean. If errors are expected, capture and assert them.
- NO EXCEPTIONS POLICY: every feature ships with unit, integration, and end-to-end tests. Don't mark a test type "not applicable". Skipping one requires the human to say exactly "I AUTHORIZE YOU TO SKIP WRITING TESTS THIS TIME".

## Problem-Solving Approach

- Fix the root cause. Don't disable functionality or add a duplicate file to get around a problem.
- Keep one shared implementation instead of parallel copies.
- Don't report something as working while any part of it is disabled or broken.
