# Special file names in `node`, `npm` and `npx`

## Entry points resolved by `node`

- `index.js` — what `require ( './folder' )` loads when that folder has no `package.json`, or when its `main` is absent or points nowhere. This is CommonJS folder resolution: ESM never guesses an index, it needs an explicit path or an `exports` map.
- `index.json` — same folder fallback as `index.js`, tried after it, and returned already parsed.
- `index.node` — same folder fallback, tried last, loaded as a compiled native addon.
- `index.d.ts` — not read by `node`, but the file editors and TypeScript pick up for a package that declares no `types`.
- `server.js` — nothing to `node` itself, but `npm start` runs `node server.js` when the package declares no `start` script.
- `app.js`, `main.js` — pure convention, no meaning to `node`, `npm` or `npx`; only some hosting platforms look for them.

## Extensions that decide how a file is loaded

- `.js` — CommonJS, unless the nearest `package.json` says `"type": "module"`, in which case it is ESM.
- `.cjs` — always CommonJS, whatever the nearest `package.json` says.
- `.mjs` — always ESM, whatever the nearest `package.json` says.
- `.json` — parsed and handed over as the module value.
- `.node` — compiled native addon, opened through `process .dlopen`.
- `.wasm` — WebAssembly module, still experimental.
- `.ts`, `.mts`, `.cts` — run through type stripping by recent versions of `node`, with `.mts` and `.cts` forcing ESM and CommonJS the same way `.mjs` and `.cjs` do.
- no extension at all — resolved by trying `.js`, `.json` and `.node` in turn, for CommonJS only.

## `package.json`

The one file that drives everything else. It matters in every folder of the tree, not only at the root: the nearest one above a file decides that file's module type.

- `name` and `version` — the identity `npm` publishes and resolves with.
- `type` — `"module"` or `"commonjs"`, the default reading of every `.js` file below it.
- `main` — the legacy entry point, used when no `exports` applies.
- `exports` — the modern entry map: it declares every public path of the package and hides everything else, with conditions such as `import`, `require`, `node`, `default` and `types`.
- `imports` — private aliases, always starting with `#`, resolvable only from inside the package.
- `bin` — the commands the package installs, the ones `npm` links into `node_modules/.bin` and `npx` runs.
- `scripts` — the named commands `npm run` executes.
- `files` — the allow-list of what gets published.
- `engines` — the `node` and `npm` versions the package claims to support.
- `workspaces` — the sub-packages `npm` installs and links together from one root.
- `dependencies`, `devDependencies`, `peerDependencies`, `optionalDependencies`, `bundleDependencies` — the five ways a package names what it needs.
- `overrides` — forced versions anywhere in the resolved tree.
- `packageManager` — the tool and version Corepack should use.
- `private` — refuses publication of the package.
- `publishConfig` — settings that apply only while publishing, such as `registry` or `access`.
- `browser`, `module`, `types`/`typings` — fields `node` ignores but bundlers and TypeScript read.

## Lock files and the installed tree

- `package-lock.json` — the exact tree `npm install` produced; committed, never published.
- `npm-shrinkwrap.json` — the same thing, but published with the package and binding for whoever installs it; it wins over `package-lock.json`.
- `node_modules/` — where the tree is installed, and the folder `require` and ESM resolution walk up through.
- `node_modules/.package-lock.json` — the hidden lock file `npm` keeps to know what is already on disk.
- `node_modules/.bin/` — the executables of the installed packages, put on `PATH` for every `npm run` script and searched first by `npx`; on Windows the shims come as `.cmd` and `.ps1` alongside the shell script.
- `node_modules/.cache/` — the conventional scratch folder tools write into.

## Configuration

- `.npmrc` — `npm` settings, read from the project folder, then `~/.npmrc` for the user, then the global `$PREFIX/etc/npmrc`, then the built-in one, the nearest winning.
- `npmrc` — the same file without the dot, the global and built-in variants.
- `~/.npm-init.js` — the module `npm init` uses to fill a new `package.json`.
- `node.config.json` — the configuration file recent versions of `node` read for their own flags, behind `--experimental-config-file`.
- `.env` — loaded into `process .env` when `node` is given `--env-file`.
- `.nvmrc` and `.node-version` — the `node` version to use; honoured by version managers, not by `node` itself.

## Publishing

- `.npmignore` — what `npm pack` and `npm publish` leave out.
- `.gitignore` — used instead when there is no `.npmignore` and no `files` field.
- `README`, `README.md`, `LICENSE`, `LICENCE`, `NOTICE`, `CHANGELOG` — included in the tarball whatever the ignore rules say, along with `package.json` and the `main` file.
- `.git`, `node_modules`, `.npmrc`, `package-lock.json`, `.DS_Store`, `npm-debug.log` — never included, whatever the allow-list says.

## Script names `npm` knows by itself

- `start`, `stop`, `restart`, `test` — runnable as `npm start` and friends, without `run`.
- `preinstall`, `install`, `postinstall` — around installation of the package.
- `prepare` — after install in the package folder and before publish, the place to build from sources.
- `prepack`, `postpack`, `prepublishOnly`, `publish`, `postpublish` — around packing and publishing.
- `pre<name>` and `post<name>` — automatically run around any script `<name>`.

## `npx`

- `node_modules/.bin/` — the first place `npx` looks for the command.
- `package.json` `bin` — what makes a package runnable through `npx` at all.
- `~/.npm/_npx/` — where `npx` installs a package it had to fetch, keyed by what was asked for.
- `~/.npm/_cacache/` — the shared `npm` cache both `npm` and `npx` download into.

## Test runner

- `test.js`, `test/` — a file or folder named `test` is picked up by `node --test`.
- `*.test.js`, `*-test.js`, `*_test.js`, `test-*.js` — the other default patterns, each one also matching its `.cjs` and `.mjs` form.
- `*.snapshot` — the files `node --test` writes and compares snapshots against, next to the test file.

## Native addons and leftovers

- `binding.gyp` — the build description `node-gyp` compiles a native addon from.
- `build/Release/*.node` — where that compilation lands and where loaders look.
- `.node_repl_history` — the REPL history file in the home folder, moved with `NODE_REPL_HISTORY`.
- `npm-debug.log` — the dump `npm` leaves behind after a failed run.
