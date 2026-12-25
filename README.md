# Apex Strategy

[![CI](https://github.com/Svonja06/apex-strategy/actions/workflows/ci.yml/badge.svg)](https://github.com/Svonja06/apex-strategy/actions/workflows/ci.yml)

**Apex Strategy** is a fully offline, client-side interactive race strategy and telemetry simulator for **Formula 1 (F1)** and **GT3** motorsport. Compare pit-stop strategies head-to-head with nonlinear tyre degradation, fuel-burn physics, undercut/overcut windows, Safety Car / VSC pit-window analysis, and seeded Monte Carlo win-probability simulations.

**Live App:** [https://svonja06.github.io/apex-strategy/](https://svonja06.github.io/apex-strategy/)

---

## Features

- **F1 & GT3 Simulation Categories**
  - Realistic race parameters: race distance, base lap time, fuel load & burn-rate lap-time delta, pit-lane loss, stationary / minimum stationary time, and optional endurance refuelling.
  - Category-specific tyre compounds: **Soft, Medium, Hard, Intermediate, Wet** for F1; **Soft, Medium, Hard, Wet** for GT3.
- **Preset Circuit Profiles & Custom Race Setup**
  - Includes 6 ready-to-run profiles: **High-Deg** (Bahrain/Barcelona style), **Low-Deg** (Monza/Red Bull Ring style), **Street** (Monaco/Singapore style), **Wet/Mixed** (Spa/Silverstone style), **GT3 Sprint** (mandatory stop & minimum stationary time), and **GT3 Endurance 3h** (refuelling & fuel-capped stints).
  - Fully editable track parameters and lap-by-lap weather condition phases (`dry`, `damp`, `wet`).
- **Interactive Stint Timeline Editor**
  - Add or remove pit stops, drag pit-stop handles directly on the timeline bar (or fine-tune with sliders/inputs), and switch compounds per stint with instant live recalculation.
  - Real-time strategy validation, cliff/condition warnings, an **F1 dry two-compound rule** compliance indicator, and a deterministic **Auto-Optimize** solver.
- **Head-to-Head Telemetry & Visual Analytics**
  - Interactive SVG **Lap-by-Lap Race Gap** chart and **Lap-Time Evolution** chart with synchronized hover readouts, pit-stop markers, and dry **Tyre Degradation Curve** preview.
  - **Undercut / Overcut Calculator**: compares pitting 1–3 laps earlier vs. later against a rival with configurable gap, rival tyre degradation multiplier, and out-lap delta.
  - **Safety Car / VSC Pit-Window Analyzer**: evaluates every race lap to identify `BOX` vs. `STAY OUT` windows and net time gained.
  - **Seeded Monte Carlo Comparison**: runs deterministic seeded simulations (`mulberry32`) with shared SC/VSC neutralisation draws and independent lap/pit noise to compute **p10 / p50 / p90** race times, win probability, and an interactive distribution histogram.
- **Offline Export & Import**
  - Export single strategies, full session bundles (config + strategies), and full simulation telemetry as **JSON**, or lap-by-lap telemetry as **CSV**.
  - Import strategy or bundle JSON files back into the simulator with schema validation.

---

## Local Development

Requirements: **Node.js 20+** and **npm**.

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Run checks
npm run lint
npm run typecheck
npm test

# Production build & preview
npm run build
npm run preview
```

---

## Architecture Overview

```text
src/
├── engine/                 # Pure TypeScript simulation kernel (zero DOM/React deps)
│   ├── types.ts            # Domain models for configs, strategies, telemetry & validation
│   ├── compounds.ts        # F1 & GT3 compound specs and condition wear/grip tables
│   ├── tyre.ts             # 3-phase nonlinear tyre degradation (warm-up, linear, cliff)
│   ├── fuel.ts             # Fuel-mass lap-time delta, burn rate & refuelling math
│   ├── pit.ts              # Pit-lane loss, stationary floor & SC/VSC neutralisation scaling
│   ├── simulate.ts         # Lap-by-lap race simulator & gap series generator
│   ├── validation.ts       # Config & strategy validator (incl. F1 two-compound rule)
│   ├── undercut.ts         # Undercut / overcut window evaluator (-3..+3 laps)
│   ├── safetyCar.ts        # SC / VSC lap-by-lap pit-window reaction analyzer
│   ├── monteCarlo.ts       # Seeded Monte Carlo simulator with common random numbers
│   ├── optimizer.ts        # Deterministic coordinate-descent strategy optimizer
│   ├── presets.ts          # F1 & GT3 circuit presets
│   ├── serialization.ts    # JSON strategy/bundle/results & RFC 4180 CSV serializer/parser
│   ├── random.ts           # Deterministic mulberry32 PRNG & Box-Muller Gaussian helper
│   ├── stats.ts            # Mean, sample std-dev, interpolated percentiles & histogram
│   └── __tests__/          # Vitest unit test suite for all engine modules
├── components/             # React + Tailwind motorsport telemetry UI
│   ├── HeaderBar.tsx
│   ├── RaceConfigPanel.tsx
│   ├── StintTimelineEditor.tsx
│   ├── TelemetryCharts.tsx
│   ├── MonteCarloPanel.tsx
│   ├── UndercutPanel.tsx
│   ├── SafetyCarPanel.tsx
│   ├── LapTelemetryTable.tsx
│   └── CompoundBadge.tsx
└── lib/                    # Formatting, theme tokens & client-side file download helpers
```

---

## Model Assumptions

- **Lap Time Composition**: Each racing lap combines the condition-adjusted base lap time, fuel-mass penalty (`fuelKg × fuelEffectPerKg`), and the three-phase nonlinear tyre delta:
  1. **Warm-up**: Out-lap penalty on the first lap of a fresh set.
  2. **Linear Wear**: Steady degradation proportional to `wearRate × degMultiplier × conditionWear × accumulatedWear`.
  3. **Cliff**: Beyond the degradation-scaled cliff age, a quadratic drop-off `cliffRate × (wear − cliff)²` models rapid thermal/mechanical fall-off.
- **Neutralisations (SC / VSC)**: Under Safety Car or VSC laps, lap times are floored at a track-specific pace factor, tyre wear accumulates at a reduced rate (`0.25×` for SC, `0.40×` for VSC), and pit-lane time loss is discounted accordingly.
- **Monte Carlo Variance**: Head-to-head comparisons use **common random numbers** for SC/VSC events (both strategies race in the same virtual race) and independent seeded noise streams for lap-time variation and occasional slow pit stops.
- **Scope**: The simulator models clean-air race pace and strategic delta rather than lap-by-lap traffic overtaking physics, DRS trains, or track-evolution rubbering-in.

---

## License

Released under the [MIT License](./LICENSE).
