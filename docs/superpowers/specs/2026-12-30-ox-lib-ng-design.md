# ox_lib-ng design

Approved in chat on 2026-12-30.

## Intent
A modern fork of `overextended/ox_lib` with a HeroUI interface and a Bun Lua-to-JS build, which existing ox_lib scripts can use unchanged.

**Goals:** every upstream backend file present; same NUI message contract; HeroUI v3 + Tailwind 4 + Font Awesome UI; Figma mockup of every UI; all TODO.md items.
**Non-goals:** translating consumer-facing Lua (`init.lua`, `imports/`, `modules/`) for other resources; an npm release.
**Failure would be:** a script written for stock ox_lib that breaks.

## Approaches
| Option | Trade-off |
| --- | --- |
| **Translate only ox_lib's own `resource/` code, keep Lua for consumers (chosen)** | Keeps compatibility; needs a boundary layer |
| Translate everything | Consumers load `imports/` in their own Lua runtime, so it breaks them |
| Run Lua inside JS (fengari) | Slow per frame, Lua 5.3, no CfxLua syntax |

## Lua to JS
- `files/lua2js`: lexer, parser, code generator for CfxLua (5.4 plus `?.`, `+=`, hash literals, `<close>`).
- Functions that call others become generators, so `Wait` and `Citizen.Await` can suspend anywhere.
- Runtime: 1-based tables, metatables, vectors, Lua patterns, truthiness, and conversion of tables to objects at each boundary.
- Return types of natives come from the `@citizenfx` typings at build time (vector, boolean, tuple).
- `imports/` and `modules/` are also compiled into the bundle for ox_lib's own use; `load()` works at runtime because the compiler is bundled.
- Exports can only return one value from JS. Several values or a vector are sent as a marker which `init.lua` unpacks.
- `--runtime=lua` builds a manifest that uses the Lua originals instead.

Known differences: whole-number floats print as `1`, not `1.0`; string length counts UTF-16 units; direct `exports.ox_lib:x()` calls that return several values get the marker table.

## Frontend
Same actions and callbacks as upstream. `nui/schema.ts` validates messages with Zod. Zustand holds theme, layout and synced state. `isEnvBrowser()` is `!window.invokeNative`; in a browser it shows `interface_background` and the dev panel.

## Additions
Theme (mode, accent, radius, blur, speed; KVP), layout editor (notify, progress, text UI; KVP), form validation and conditional fields, state sync, keybind manager, debug overlay, bone raycast, spatial audio, name rotation (`--obfuscate`, off by default), HMR manifest (`--dev`).

## Figma
The MCP quota is exhausted, so `design/figma-plugin` draws the mockups as editable layers on page `ox_lib - ng`, each over an `interface_background` instance. The user runs it once.

## Licence
LGPL-3.0-or-later, as upstream requires. Not Apache-2.0.
