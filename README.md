[![Ambigram · The same sculpture reads AMOR from the front and LOVE after a 90° turn](docs/images/banner.png)](https://ambigram.joan.engineer/)

**Ambigram** turns two words into one 3D-printable sculpture. Try **AMOR**, then rotate it a quarter turn to read **LOVE**.

[**Open the editor ↗**](https://ambigram.joan.engineer/editor/) · [Explore examples](https://ambigram.joan.engineer/#studio) · [Documentation](docs/README.md)

[![Editor with the AMOR sculpture, letter controls and both reading previews](docs/images/editor.png)](https://ambigram.joan.engineer/editor/?example=amor)

Drag letters, engrave a base and inspect each layer in your browser. Export **3MF, STL or OBJ** for a slicer, **SVG** for flat artwork or **JSON** to keep editing.

## Run locally

With Bun and Node.js 24+ installed, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open [the local editor](http://localhost:5173/editor/). Run `bun test` for the regression suite.

Built with React, TypeScript, Three.js and Manifold WebAssembly.

[Dependencies](docs/development.md#dependencies) · [Testing](docs/testing.md) · [Contributing](CONTRIBUTING.md)
