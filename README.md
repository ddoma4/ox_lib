# ox_lib (HeroUI rewrite)

A FiveM utility library with a rewritten interface built on HeroUI. It provides the same Lua API as ox_lib, plus text and image drawing functions and a Figma plugin for the UI screens.

This is a rewrite of [overextended/ox](https://github.com/overextended/ox) 3.43.2. The original project is licensed under LGPL-3.0-or-later; see [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

## Screenshots

| | |
| --- | --- |
| Notifications, progress bar and text UI<br>![Notifications, progress bar and text UI](.github/screenshots/feedback.jpg) | Radial menu<br>![Radial menu](.github/screenshots/radial.jpg) |
| Context menu<br>![Context menu](.github/screenshots/context.jpg) | List menu<br>![List menu](.github/screenshots/list.jpg) |
| Input dialog<br>![Input dialog](.github/screenshots/form.jpg) | Settings (`/ox_lib`)<br>![Settings](.github/screenshots/theme.jpg) |
| Keybinds<br>![Keybinds](.github/screenshots/keybinds.jpg) | Skill check<br>![Skill check](.github/screenshots/skillcheck.jpg) |

## What's different

- **Interface:** rebuilt with React and HeroUI, styled with Tailwind CSS.
- **Typography:** Poppins for the whole UI. Greek and Cyrillic fall back to Inter, since Poppins has no letters for them. Hungarian letters are included.
- **Drawing:** `lib.drawText` and `lib.drawImage` draw text and PNG/SVG images on the screen or in the world.
- **Design:** a Figma plugin in [design/figma-plugin](design/figma-plugin) draws the UI screens, including the drawing screens.

## Drawing

```lua
-- Text in the world, following a ped
local label = lib.drawText({
    text = '**[E]** Talk',
    entity = ped,
    offset = vec3(0, 0, 1),
    icon = 'comment',
    background = true,
})

-- Text at a fixed place on the screen
lib.drawText({ text = 'Legion Square', position = vec2(0.5, 0.1), size = 32, weight = 600 })

-- PNG or SVG: a file, a URL, or an SVG string
local logo = lib.drawImage({ file = 'images/logo.svg', coords = coords, width = 96, distance = 25 })

lib.updateDraw(label, { text = 'Busy' })
lib.removeDraw(logo)
```

- **Range:** world drawings hide beyond 10 metres and shrink with distance. Change this with `distance`, and set `scale = false` to keep the size fixed.
- **Cleanup:** a drawing disappears when you remove it, when its entity is gone, or when the resource that created it stops.
- **Walls:** they don't hide drawings, because the UI draws over the game.
- **Image files:** list them under `files` in your own resource's `fxmanifest.lua`.

## Installation

1. Download `ox_lib-<version>.zip` from the [releases page](https://github.com/ddoma4/ox_lib/releases).
2. Unzip it into your server's resources folder, for example `resources/[standalone]/ox_lib`.
3. Add `ensure ox_lib` to `server.cfg`, before any resource that uses it.
4. Restart the server or run `restart ox_lib`.

Players find every setting in one menu, with `/ox_lib` or F10: the theme, notifications, layout, keybinds, commands and language.

The release zip contains the built runtime (`resource/`, `dist/`), the web UI (`web/build/`), and the Lua imports, modules and locales.

## Building from source

Requirements: [Bun](https://bun.sh).

```powershell
bun install
bun install --cwd web
bun run --cwd web build
bun files/build.js
```

- `bun run --cwd web build` type-checks and builds the web UI into `web/build/`. The manifest loads the UI from there.
- `bun files/build.js` builds the runtime into `resource/` and `dist/`.

For development, `bun run --cwd web dev` starts the UI dev server on port 3000. Its example panel includes a "Drawing" group.

## Tests

```powershell
bun test
```

The suite runs 94 tests across 8 files.

## Configuration

Two convars control the user and ban systems:

| Convar | Default | Effect |
| --- | --- | --- |
| `ox_enableUserSystem` | `false` | Enables the user system. Supported frameworks (ox_core, ESX, QB/QBox) always enable it. |
| `ox_enableBanSystem` | follows the user system | Enables the ban system. Can only be on when the user system is on. |

Add them to `server.cfg` with `set`, for example `set ox_enableUserSystem true`.

## Project layout

| Path | Contents |
| --- | --- |
| `src/` | Server and client TypeScript sources, bundled into `dist/` |
| `package/` | Shared TypeScript package used by the runtime |
| `web/` | HeroUI interface (React, Vite) |
| `imports/`, `modules/`, `locales/` | Lua API, classes and translations |
| `files/` | Build scripts |
| `design/figma-plugin/` | Figma plugin for the UI screens |
| `tests/` | Test suite |

Generated files (`resource/*.js`, `dist/`, `web/build/`, `node_modules/`) are not in the repo; build them as described above.
