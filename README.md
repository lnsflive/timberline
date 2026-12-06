<p align="center">
  <a href="docs/cover-art/timberline-icon.png"><img src="docs/cover-art/timberline-icon.png" width="160" alt="Timberline app icon with three amber blocks"></a>
</p>

<h1 align="center">Timberline</h1>

<p align="center">Remove blocks from a 54-piece wooden tower and see how long you can keep it standing.</p>

<p align="center"><a href="https://jaimegonzalezjr.com/games/timberline/">Play Timberline</a> · <a href="#run-locally">Run locally</a></p>

## Index

- [Screenshots](#screenshots)
- [Overview](#overview)
- [Features](#features)
- [Tools and environment](#tools-and-environment)
- [Process](#process)
- [Run locally](#run-locally)
- [Verification](#verification)

## Screenshots

<table>
  <tr>
    <td><a href="docs/screenshots/desktop.png"><img src="docs/readme/screenshots/desktop.png" width="240" alt="Starting tower and round controls on desktop"></a></td>
    <td><a href="docs/screenshots/played-10.png"><img src="docs/readme/screenshots/played-10.png" width="240" alt="Tower still standing with ten blocks removed and 44 remaining"></a></td>
    <td><a href="docs/screenshots/phone.png"><img src="docs/readme/screenshots/phone.png" width="240" alt="Timberline game and controls on a phone-sized screen"></a></td>
  </tr>
</table>

Open an image to see the full gameplay capture.

## Overview

Timberline is a single-player block-tower game by Jaime Gonzalez Jr. The tower starts with 18 alternating rows of three blocks. Remove one block at a time and let the tower settle. A removal counts toward your best score once the tower holds.

## Features

- Click or tap a block below the top row to pull it out. With the board focused, use the arrow keys to select a block and press Enter to pull it.
- Drag the background to orbit the tower. Use the camera buttons to turn 90 degrees.
- Start over with **New tower**, or choose **Play again** after a collapse.
- Keep a best standing score in the same browser.

## Tools and environment

| Purpose | Tools |
| --- | --- |
| Application | JavaScript, HTML, CSS, Vite |
| 3D rendering | Babylon.js and WebGL |
| Rigid-body physics | Havok WebAssembly |
| Best score | Browser local storage |
| Verification | Playwright and Chromium |

## Process

Babylon.js renders the tower and lets players pick blocks and orbit the camera. The layers start slightly offset. Havok simulates friction during each pull and tests whether the remaining tower can support its weight. A move counts toward the best score once the tower settles.

## Run locally

Use Node.js 22.12 or later, or Node.js 20.19 or later in the 20.x line. Play in a browser with WebGL and WebAssembly SIMD support.

From the Timberline project directory, run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Verification

```sh
npm run build
npm run preview
```

The build writes static assets to `dist/`. Open the preview URL to exercise the production build.

Playwright with Chromium verified mouse, touch, and keyboard removal, camera rotation, score persistence, collapse detection, and restart.
