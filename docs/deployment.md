[Documentation](README.md) / Deployment

# Deployment

Use [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) with the existing GitHub repository. [wrangler.jsonc](../wrangler.jsonc) defines the static assets and custom domain. The GitHub Actions regression workflow runs separately.

## Connect once

1. In [GitHub installed apps](https://github.com/settings/installations), open **Cloudflare Workers and Pages → Configure**. If repository access is restricted, add **ambigram-web** without removing existing repositories.
2. In [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create an application and import that GitHub repository. For an existing Worker, use **Settings → Build → Connect** instead.
3. Enter these settings and select **Save and Deploy**.

| Setting           | Value                                                       |
| ----------------- | ----------------------------------------------------------- |
| Worker name       | `ambigram-web`                                              |
| Production branch | `main`                                                      |
| Root directory    | `/`                                                         |
| Build command     | `bun install --frozen-lockfile && bun run build:cloudflare` |
| Deploy command    | `npx wrangler@4.173.1 deploy`                               |
| Build variable    | `SKIP_DEPENDENCY_INSTALL=1`                                 |

The [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) supplies Bun. The explicit install selects the Bun lockfile even though npm CI also has a lockfile. Linting, type checking and the Vite build must succeed before Cloudflare runs the deploy command. Only `dist/` is served. Keep credentials out of Git.

Other branches run `npx wrangler preview`, which checks that the branch builds and uploads without touching production. It needs the empty `previews` block in [wrangler.jsonc](../wrangler.jsonc). Previews have no public URL while `workers.dev` previews are disabled for the Worker.

## Publish and verify

Once connected, push to `main`. Check for **Workers Builds: ambigram-web** on the pushed commit and inspect the build in Cloudflare. If only GitHub Actions appears, check the app's repository access and the Worker's build connection. Use `bun run deploy:check` for a local dry run. Production releases go through Workers Builds.

Verify the [showcase](https://ambigram.joan.engineer/), [editor](https://ambigram.joan.engineer/editor/), [examples ZIP](https://ambigram.joan.engineer/Ambigram-collection.zip) and [crawler guide](https://ambigram.joan.engineer/llms.txt). Use a fresh browser context to check AMOR / LOVE and a working 3D model. Keep existing drafts intact.

To recover a previous release, check Cloudflare's deployment history for `ambigram-web` and roll back to the last verified version. Recheck both pages and the ZIP.
