1. Architecture and Build Pipeline (Bun + Lua-to-JS)

    [x] Bun Build Pipeline: Configure startup compilation process (.lua to .js transpilation and bundle generation).

    [x] Lua-to-JS Interop Layer: Implement fast conversion helpers for boundaries between FiveM's Lua 5.4 and V8 (JS) runtimes (vector3/vector4 types, 1-based vs. 0-based array indexing, table-to-object conversion).

    [x] Type-Safe NUI Bridge: Build a RegisterNuiCallback and SendNUIMessage wrapper with Zod or native TypeScript schema validation to prevent runtime nil/undefined errors.

    [x] Reactive State Management (Shared State Sync): Develop a lightweight, declarative state synchronization system (based on Zustand / State Bags) that automatically updates HeroUI components on client or server state changes.

    [x] Hot-Module Replacement (HMR) Dev Mode: Set up a development workflow where the NUI connects to a local Bun dev server (via iframe / dev URL), allowing instant UI updates without restarting the resource.

2. UI and HeroUI Integration

    [x] Migration from Mantine to HeroUI: Rewrite existing components (notify, progressBar, textUI, context, alertDialog, skillCheck, radial) using HeroUI and Tailwind CSS.

    [x] Per-Player Theme Engine:

    [x] Persist user preferences client-side using KVP (SetResourceKvp).

    [x] Create a global CSS variable injector for real-time theme switching without reloading the UI.

    [x] Support customizable options: Dark/Light mode, accent color, border radius, backdrop blur intensity, and animation speed.

    [x] Interactive "Edit Layout" Mode: Implement a drag-and-drop interface allowing players to reposition notify, progressBar, and textUI elements on their screen.

    [x] Advanced Input Dialog (Form Builder):

    [x] Real-time client-side validation (regex, min/max constraints).

    [x] Asynchronous server-side validation while typing (e.g., checking license plate or character name availability).

    [x] Support for conditional fields (dynamic visibility based on the state of other form inputs).

3. Gameplay and FiveM-Specific Utility Extensions

    [x] Advanced Raycast & Bone-Detection Helper: Create a zero-overhead client-side raycast system for accurate detection of vehicle bones (trunk, hood, door handles) and world objects.

    [x] Centralized Command & Keybind Manager UI:

    [x] Automatically collect all registered lib.addCommand and lib.addKeybind calls across resources.

    [x] Build a searchable, categorized UI menu (accessible via F10 or settings) featuring descriptions and rebindable hotkeys.

    [x] Client-Side Payload Obfuscation (Security): Add an optional Bun build flag that dynamically hashes or rotates lib.callback and NUI callback names at build time to mitigate Lua executor exploits.

    [x] Smart Spatial Audio System (lib.playSpatialSound): Implement a Web Audio API-based 3D sound engine within the NUI supporting distance-based attenuation and wall occlusion.

4. Developer Experience (DX) & Debugging

    [x] Built-in Profiler / Debugger Overlay (lib.debug): Create a real-time HeroUI diagnostic overlay displaying:

    [x] Active points count and player proximity.

    [x] Execution response times (ms) for running callback calls.

    [x] Memory usage and NUI message traffic.

    [ ] Backward Compatibility Testing: Verify that external resources built for standard ox_lib function seamlessly with the new interoperability layer.

        Done outside the game: every upstream export is present, and the compiled code passes the UI flows. Still to do: run existing resources on a FiveM server.