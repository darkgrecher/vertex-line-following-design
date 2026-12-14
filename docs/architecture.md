# Architecture

LineMavericks runs entirely in the browser. The build produces a single HTML file that embeds the UI, model, assets, example sketches, and worker code. At runtime the browser creates the sketch worker from that embedded code using a Blob URL.

```mermaid
flowchart LR
    Build[3D build explorer]
    Arena[Arena scene and controls]
    Editor[Sketch editor]
    Worker[Sketch Web Worker]
    Board[Virtual ESP32 and motor driver]
    Motion[Wheel motion and track sampling]

    Build -->|Robot model| Arena
    Editor -->|Sketch and hardware settings| Worker
    Arena -->|Pose and lighting| Worker
    Worker -->|GPIO, ADC and PWM calls| Board
    Board -->|Wheel speeds| Motion
    Motion -->|IR readings| Board
    Worker -->|Pose and wheel snapshots| Arena
    Worker -->|Diagnostics, Serial and watches| Editor
```

| Area | Entry points |
| --- | --- |
| 3D model, part inspection, and wiring | [model.js](../robot-3d-source/model.js), [wiring.js](../robot-3d-source/wiring.js), [pinouts.js](../robot-3d-source/pinouts.js) |
| Arena rendering, controls, and built-in driving | [arena.js](../robot-3d-source/arena.js), [arena-panels.js](../robot-3d-source/arena-panels.js) |
| Track geometry, wheel motion, and IR response | [arena-physics.js](../robot-3d-source/arena-physics.js), [arena-calibration.js](../robot-3d-source/arena-calibration.js), [dextron.js](../robot-3d-source/dextron.js) |
| Sketch editing and worker messages | [panel.js](../robot-3d-source/sketch/panel.js), [client.js](../robot-3d-source/sketch/client.js), [worker-entry.js](../robot-3d-source/sketch/worker-entry.js) |
| Sketch parsing, validation, and execution | [syntax.js](../robot-3d-source/sketch/syntax.js), [validate.js](../robot-3d-source/sketch/validate.js), [interpreter.js](../robot-3d-source/sketch/interpreter.js) |
| Virtual hardware and simulation loop | [board.js](../robot-3d-source/sketch/board.js), [runtime.js](../robot-3d-source/sketch/runtime.js) |
| Standalone HTML assembly and local preview | [build.mjs](../robot-3d-source/build.mjs), [preview.mjs](../robot-3d-source/preview.mjs) |

The built-in controller advances the car in the arena using its own calibration and steering. In sketch mode, the worker runs the submitted program and reads motor outputs from the virtual GPIO and PWM state. Each simulated millisecond it advances the wheels, samples the track under the sensor bar, and feeds the updated readings back into the virtual board. The browser renders the returned pose and telemetry.

The Node test suite exercises course geometry, calibration and placement, the interpreter, and virtual hardware behavior without WebGL. From the repository root, run `npm --prefix robot-3d-source test`. GitHub Actions also rebuilds the standalone file and checks that it matches the checked-in copy used by GitHub Pages. See the [Arduino simulator guide](../ARDUINO-SIMULATOR.md) for API and timing limits.
