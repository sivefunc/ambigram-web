# Contributing to Ambigram

## Report an issue

Include the browser, operating system, steps, expected result and what happened. For geometry issues, provide a minimal project JSON and the layer height and line width. Reproduce the problem with sample words before sharing. Remove private labels, personal paths and account details from files and screenshots.

## Make a change

1. Fork the repository, clone your fork and create a branch from `main`.
2. Run `bun install --frozen-lockfile` and `bun run dev`. See [development](docs/development.md) for prerequisites and the source map.
3. Keep the change focused. Add a test that reproduces a bug before fixing it. Include a short recording or screenshot for visible changes.
4. Run `bun fmt`, `bun run lint`, `bun run typecheck` and `bun test`. Follow [testing](docs/testing.md) for browser, geometry and export checks.
5. Review `git diff` and open a pull request against `main`. Describe the change, how you tested it and any remaining print or browser limits.

Update both lockfiles when dependencies change. Keep generated builds, exported models, archives, local logs and user projects out of commits. Small, anonymized regression inputs belong in [tests/fixtures](tests/fixtures/).

## Commits and privacy

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) with a short, imperative subject. Examples include `fix(layout): preserve repeated spaces` and `docs(editor): explain joint measurements`.

Use your GitHub-provided private commit address from [email settings](https://github.com/settings/emails). Check both author and committer before pushing.

```sh
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
git diff --cached --check
```

For changes co-authored by Codex, add a blank line after the commit message and include this trailer.

```text
Co-authored-by: Codex <codex@openai.com>
```

Agent instructions live in [AGENTS.md](AGENTS.md). Keep shared guidance there so Claude Code and other agents use the same decisions.
