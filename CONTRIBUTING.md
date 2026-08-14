# Contributing to dsh-history

Thanks for taking the time to contribute! 🎉

`dsh-history` is a small, focused plugin that recalls the current session's command history in the DSH Web composer. Every contribution — a bug report, a typo fix, a new test, or a feature — is appreciated.

By participating in this project, you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md).

## Getting started

You need [Node.js](https://nodejs.org/) 18+ (we develop and CI on 20/22) and `npm`.

```sh
git clone https://github.com/xuender/dsh-history.git
cd dsh-history
npm install   # no runtime deps; only needed if you want npm ci-style installs
npm test      # runs scripts/smoke-test.mjs (pure Node, no browser needed)
```

The test suite has **zero external dependencies** — it loads `lib/client.js` with a stubbed browser environment and asserts registration, plugin shape, and history helper behavior. If it passes locally, CI will pass too.

## Where to ask or report

| Topic | Where |
| --- | --- |
| Bug reports | [Issues → Bug report template](../issues/new?template=bug_report.yml) |
| Feature requests | [Issues → Feature request template](../issues/new?template=feature_request.yml) |
| Usage & configuration questions | [Discussions](https://github.com/xuender/dsh-history/discussions) |
| Security vulnerabilities | **Never** in a public issue — see [SECURITY.md](./SECURITY.md) |

## Issue labels & first-time contributors

Issues are labelled so newcomers can find a good entry point:

| Label | Meaning |
| --- | --- |
| 🎯 `good first issue` | Beginner-friendly: small scope, the expected outcome is described, maintainers are ready to guide you. **Start here if you are new.** |
| 🙋 `help wanted` | The maintainers would like outside help; larger or less specified than `good first issue`. |
| 🐛 `bug` / ✨ `enhancement` / 📖 `documentation` | The issue category. |
| 🔥 `critical` / ⚠️ `major` / 🟢 `minor` | Bug severity (filled in from the bug report template). |

**To pick up an issue:** comment on it (e.g. “I'd like to work on this”), wait for a maintainer to assign it to you, then open a pull request. This avoids two people doing the same work.

## Development workflow

### Project layout

```
lib/client.js        # browser bundle: history recording + ↑/↓ navigation + dock indicator
lib/index.js         # host half (placeholder for loader resolution)
scripts/smoke-test.mjs  # the test suite (npm test)
cordis.yml           # DSH patch overlay that inserts the plugin entry
```

### Coding conventions

- **No build step.** `lib/client.js` is a hand-authored classic script (ES5-ish) that registers via `window.__ModuleLoader__.load({ id, factory })` — keep it dependency-free and browser-compatible.
- Keep the scope tight: one feature or fix per pull request.
- Update the README (English **and** Simplified Chinese) when behavior or install steps change.
- Never break the smoke test; add assertions when you change history logic.

### Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: recall draft when pressing ↑ after editing
fix: ignore IME composition while stepping history
docs: add social preview image to README
chore: add CI workflow
test: cover cap-dropping of oldest entries
```

### Pull request process

1. [Fork](https://github.com/xuender/dsh-history/fork) the repo and clone your fork.
2. Create a branch: `git checkout -b fix/<short-description>` (or `feat/`, `docs/`).
3. Make your change, then run `npm test` until it passes.
4. Commit with a Conventional Commit message and push to your fork.
5. Open a pull request against `main` and fill in the description.

**PR checklist (the CI checks these too):**

- [ ] `npm test` passes locally
- [ ] No unrelated changes (check the diff before pushing)
- [ ] README updated if user-facing behavior or install steps changed
- [ ] Commit message follows Conventional Commits

Maintainers will review your PR, and CI must be green before merge. Thank you for helping make `dsh-history` better! 💙
