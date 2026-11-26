# ASTRAFLUX — Rocket Run

High-end 3D mobile arcade car-launch and vehicle-upgrade game built with **TypeScript**, **React 19**, **Vite 8**, and **Three.js (WebGL 2)**.

## Overview

Launch an original futuristic sports car (**ASTRAFLUX V-01**) equipped with twin rocket boosters across **NEBULA CORRIDOR** — a 1,200-meter authored sci-fi elevated highway suspended above an alien ringed planet. Earn Flux Credits every run and reinvest them into **Slingshot**, **Car**, and **Income** upgrades to visually evolve your rig and conquer all seven sections of the track.

## Features

- **Original 3D Futuristic Sports Car & Slingshot Rig**: Sculpted clearcoat metallic bodywork, animated steering & suspension, reactive LED lights, twin articulated rocket boosters with custom GLSL plasma flame shaders, and 4 visual upgrade tiers.
- **NEBULA CORRIDOR (1,200m Authored Level)**: Continuous spline-generated elevated highway across 7 deliberate sections — *Launch Deck*, *Acceleration Straight*, *First Obstacle Zone*, *Mega Ramp*, *Rocket Boost Zone*, *Final Acceleration*, and *Finish Portal*.
- **Outer-Space Environment**: Custom GLSL cosmic nebula sky dome, Fresnel-lit alien ringed planet with orbiting moon, layered starfield, floating asteroids, and instanced orbital megastructures.
- **Deterministic Arcade Physics**: 60Hz fixed-timestep simulation with automatic drive, smooth mobile touch & swipe steering, ramp launch impulse & landing compression, Rocket Boost system, Speed Gates, Energy Orbs, and forgiving guardrails.
- **Three Primary Upgrades**: Exponentially scaled **Slingshot**, **Car** (including Rocket Booster Mk tiers & visual milestones), and **Income** multiplier persisted in versioned `localStorage`.
- **Procedural Web Audio Synthesizer**: Real-time turbine hum, rocket thruster roar, combo coin chimes, launch punch, impact crunches, and victory fanfare.
- **Mobile-First Performance**: Portrait Galaxy Ultra layout, safe-area support, decoupled React UI (`useSyncExternalStore`), GPU particle pooling, instanced architecture, and High (Bloom) / Performance graphics presets.

## Getting Started

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` — Start local Vite dev server
- `npm run build` — Type-check and build production bundle
- `npm run preview` — Preview production build locally
- `npm run test` — Run Vitest unit & deterministic simulation test suite
- `npm run typecheck` — Strict TypeScript verification

## Central Configuration

- **Branding & Product Name**: `src/config/branding.ts`
- **Economy, Upgrade Curves & Formulas**: `src/config/economy.ts`
- **Physics, Track Dimensions & Graphics Presets**: `src/config/gameplay.ts`
- **Authored Level Layout**: `src/level/levelData.ts` and `src/level/TrackSpline.ts`
