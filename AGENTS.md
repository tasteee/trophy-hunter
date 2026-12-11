# Trophy Hunter agent instructions

Read the [Comanche architecture notes](../christmas-0/docs/ARCHITECTURE.md) for the game, building kit, and data pipeline.

## Running the game locally

- On Windows, use `npm run desktop:dev` from this repository for normal gameplay, visual checks, and interactive debugging. Reuse a running Tauri instance from this checkout when practical. Bring the game window to the foreground when testing first-person mouse look.
- For performance measurements, use the standalone executable from `npm run desktop:build`. Run one game instance and keep the route, window size, render resolution, and Low performance mode consistent across runs.
- Use `npm run dev` in a browser when testing web-specific behavior or browser compatibility. Use `npm run build` to produce the web release in `dist/`.
