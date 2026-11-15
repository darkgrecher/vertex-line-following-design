# Arduino sketch simulation — implementation handoff for GPT 6.1 SOL

Prepared for the existing LineMavericks viewer on 15 November 2026.

## 1. Objective and completion boundary

Add an Arduino Code section to the Arena simulation. The user must be able to paste a supported ESP32 Arduino sketch or open a single `.ino` file, validate it, and simulate its effect on the existing car in any arena.

The sketch must actually determine motor commands, sensor interpretation, and any calibration. Some sketches intentionally have no calibration. Others calibrate in `setup()`, in `loop()`, or after a button press. All are legitimate scenarios.

Implement a bounded Arduino/C++ subset interpreter for this first release. Clearly call it a **sketch simulator**, not an ESP32 emulator or an Arduino compiler. It does not execute an ESP32 binary. It does not establish that a sketch will compile for a real board. Unsupported syntax, APIs, and libraries must produce useful diagnostics; they must never be ignored silently.

The deliverable remains a self-contained HTML file that runs offline, including when opened directly with `file://`. No accounts, remote compilation service, CDN dependencies, firmware uploads, or publication are part of this task.

Success means changing the sketch changes the car's actual motion. Displaying submitted code while the original controller drives does not satisfy this requirement.

## 2. Existing project and integration points

Workspace: `D:/Vertex line following`

Source directory: `D:/Vertex line following/design/robot-3d-source`

Generated deliverable: `D:/Vertex line following/design/line-following-car-3d.html`

Inspect the current files before editing; these descriptions reflect the inspected version:

| File | Role and required treatment |
| --- | --- |
| `arena.js` | Arena lifecycle, rendering, lighting controls, calibration controls, drag-and-drop, telemetry. Add mode selection and worker integration here; keep the interpreter elsewhere. |
| `arena-physics.js` | Geometry queries and `ArenaDrive`. Its `step()` calculates built-in PID motor speeds; `stepRoute()` follows the Dextron route. Neither is a user-code controller. Extract reusable motion/sensor functions. |
| `arena-calibration.js` | `rawIR()`, illustrative lighting interference, `SpinCalibration`. Reuse raw optical sampling where appropriate, but do not run `SpinCalibration` automatically in sketch mode. |
| `arena-placement.js` | Exact placement, progress initialization, calibration reset. Add a mode-aware placement path without resetting sketch variables implicitly. |
| `arena-lighting.js` | Visible overhead lights and reflections. Preserve it. |
| `dextron.js` | Dextron geometry, texture painting, and route data. Preserve geometry and the corrected straight right edge; bypass route assistance in sketch mode. |
| `arena.html`, `arena.css` | Arena panels and styles. Add the Code panel and code-specific controls here. |
| `model.js`, `wiring.js`, `pinouts.js` | Existing car model, connections, and pin labels. Preserve the build explorer; use its wiring as the default hardware configuration. |
| `build.mjs` | Bundles JS and assets into the final HTML. Extend it to embed the worker and any editor assets. Do not edit the generated bundle manually. |
| `arena-physics.test.mjs`, `arena-calibration.test.mjs`, `arena-placement.test.mjs` | Existing regression tests. Preserve their built-in-mode behavior. |

The source uses native ES modules and Node's test runner. Three.js and esbuild currently live under `tmp/robot3d-build/node_modules`. Avoid introducing a framework migration.

## 3. User experience

Add a controller selector visible in Arena:

- **Built-in controller**: today's behavior, including its calibration and Dextron route assistance.
- **Arduino sketch**: the submitted sketch controls the car.

Add a **Code** tab next to Drive, Lighting, and Calibration. Provide:

- An editable monospaced code area with line numbers and a larger editing view.
- Open `.ino`, Save `.ino`, and clearly named example sketches.
- Validate, Run, Pause/Resume, Stop, and Restart sketch.
- An Arduino-ESP32 API profile selector: **2.x** or **3.x**.
- A sensor-interface selector with an explicit explanation of digital versus simulated analog input.
- A diagnostics list with severity, line, column, explanation, and supported alternative where possible.
- A bounded Serial Monitor with Clear and auto-scroll controls.
- Sensor readings, GPIO modes/levels, PWM duty, motor direction, and motor speed.
- Two momentary calibration-button controls, CAL1 and CAL2.
- Optional variable watches for user-selected globals, including array elements. Use these for inspecting thresholds without guessing variable names.

A lightweight bundled editor or a carefully implemented textarea is sufficient. Do not add a large editor dependency before the runtime works. A source line should be navigable from a diagnostic.

Use the label **Validate sketch**. Do not label subset validation “ESP32 compilation successful.”

Keep editing and execution separate. An active run uses an immutable validated source snapshot. Edits become a draft with an “Unapplied changes” indication. They take effect only after validation and restart. Never replace instructions midway through execution.

Preserve drafts between visits when browser storage is available. Storage failure under local-file restrictions must not break the editor. Open/Save `.ino` remains the portable backup. Do not overwrite a draft automatically when selecting an example.

## 4. Fixed default hardware mapping

These are GPIO numbers, not physical header positions:

| Component | Signal | GPIO |
| --- | --- | --- |
| Left motor A | PWMA | 2 |
| Left motor A | AIN1 | 4 |
| Left motor A | AIN2 | 16 |
| Right motor B | PWMB | 19 |
| Right motor B | BIN1 | 18 |
| Right motor B | BIN2 | 5 |
| TB6612 | STBY | 17 |
| IR S0, leftmost | Output | 25 |
| IR S1 | Output | 26 |
| IR S2, center | Output | 27 |
| IR S3 | Output | 14 |
| IR S4, rightmost | Output | 12 |
| OLED | SDA | 21 |
| OLED | SCL | 22 |
| CAL1 | Active-low input | 32 |
| CAL2 | Active-low input | 33 |

The existing buttons have external pull-ups: released HIGH, pressed LOW. Releasing a pointer, cancelling a touch, losing focus, stopping, or restarting must release a simulated momentary button so it cannot get stuck.

Keep wiring fixed by default. A sketch writing the wrong GPIO should visibly fail to drive the intended component. Do not infer intended wiring from variable names or silently remap pins. If editable wiring is added later, make the change explicit and reset the runtime configuration.

## 5. Runtime architecture

Recommended flow:

```text
Editor -> tokenizer/parser -> semantic validation -> resumable program
                                                     |
                                              Web Worker
                                                     |
                         interpreter <-> virtual GPIO/ADC/PWM/Serial
                                                     |
                              motor driver -> motion -> raw sensors
                                                     |
                                   snapshots -> Three.js viewer
```

Run the interpreter, virtual hardware, sensor sampling, and sketch-mode physics in the same worker. This gives synchronous `analogRead()` and `digitalRead()` access to the state produced by the previous physics step. Do not make every sensor call a round trip to the UI.

Keep Three.js, DOM access, and editing on the main thread. Render worker snapshots; do not independently advance a second copy of sketch-mode physics in `arena.js`.

Suggested new modules, all below `robot-3d-source/`:

```text
sketch/tokenizer.js
sketch/parser.js
sketch/validate.js
sketch/interpreter.js
sketch/types.js
sketch/arduino-api.js
sketch/virtual-board.js
sketch/motor-driver.js
sketch/scheduler.js
sketch/worker-entry.js
sketch/client.js
sketch/examples.js
sketch/*.test.mjs
```

Names may change if the ownership boundaries remain clear. Avoid one giant script combining parsing, rendering, and physics.

### Worker protocol

Use validated message schemas and monotonically increasing run IDs. Suggested commands:

`validate`, `load`, `run`, `pause`, `resume`, `stop`, `restart`, `setLighting`, `setButton`, `setPose`, `setPlayback`, `watchVariables`.

Responses:

`diagnostics`, `state`, `snapshot`, `serial`, `runtimeError`.

Include run ID, sequence number, simulation time, and source revision in relevant messages. Discard responses from old runs. Configuration updates take effect at simulation boundaries and are included in replay data.

Snapshots should include pose, wheel travel, motor output and actual speed, five raw readings, five digital levels, pin state, lifecycle status, bounded variable watches, and optional display state. Do not attach the complete AST or growing console history to every frame.

### Isolation and limits

Never pass sketch text to JavaScript `eval()`, `Function()`, injected script tags, or regex-based C++-to-JavaScript execution. A worker alone is not a security boundary if arbitrary submitted JavaScript can run inside it.

Execute only parsed instructions against an allowlisted Arduino API. No access to browser globals, network, storage, filesystem, imports, or host object properties. Render Serial and diagnostics as text, never HTML.

Bound source size, token count, AST depth, array lengths, interpreter memory, call depth, instructions per quantum, queued messages, and Serial output. Publish the limits in support documentation. Suggested starting limits: 128 KiB source, 64 call frames, 64 KiB pending Serial buffer, 2,000 displayed Serial lines. Tune measured limits without changing language meaning silently.

The UI must be able to terminate and recreate a stalled worker. Unexpected worker failure stops the run and freezes motion with a visible error; it must not leave the viewer moving on stale motor commands.

## 6. Supported language contract

Implement a small, correctly defined language subset, then expand it deliberately. Unsupported syntax must be rejected before execution, including unsupported functions in code that has not yet run.

The first practical release should cover:

- `void setup()` once and `void loop()` repeatedly after setup returns.
- Global and local variables, constants, block scope, scalar parameters, scalar return values, helper functions, forward declarations, and local `static` variables.
- `bool`, `char`, `byte`, `int`, `unsigned int`, `long`, `unsigned long`, common fixed-width integer aliases, `float`, and `double`.
- One-dimensional fixed-size arrays and indexed reads/writes; global arrays may be used by helper functions. Diagnose array parameters and pointer operations until supported.
- Decimal and hexadecimal constants, floating literals, strings for printing, and common suffixes such as `UL`.
- Arithmetic, comparisons, boolean operators with short-circuiting, bitwise operators, assignments, compound assignments, prefix/postfix increment, and explicit supported casts.
- `if/else`, `for`, `while`, `do/while`, `break`, `continue`, and `return`.
- Comments, a virtual `Arduino.h`, and object-like constant `#define` declarations. Reject unsupported preprocessing rather than deleting directives.

Specify operator precedence and associativity. Maintain source locations through parsing and execution. Report uninitialized reads, invalid array indexing, division by zero, and unsupported conversions clearly.

Do not use JavaScript arithmetic rules accidentally: integer division truncates toward zero; unsigned arithmetic wraps at the declared width; boolean short-circuiting prevents evaluation of the unused operand. Implement or explicitly reject signed-overflow cases and ambiguous side-effect expressions. Match the intended ESP32 type sizes; document approximations. Timer idioms such as `(unsigned long)(millis() - start)` must work across wraparound.

Initial exclusions may include templates, arbitrary classes, pointers, heap allocation, exceptions, FreeRTOS tasks, interrupts, Wi-Fi, Bluetooth, inline assembly, direct registers, and arbitrary external libraries. A library name in an `#include` does not make it supported.

Avoid “recognizing” a PID sketch and substituting a built-in algorithm. Every accepted helper function and control statement must execute according to the interpreter's documented semantics.

## 7. Arduino API contract

Implement and test these core functions before adding broad library compatibility:

| API | Expected simulator behavior |
| --- | --- |
| `pinMode`, `digitalWrite`, `digitalRead` | Maintain virtual pin modes and levels; implement the declared INPUT, OUTPUT, and INPUT_PULLUP profile. Diagnose invalid pins and unsupported combinations. |
| `analogRead` | Read the configured sensor interface. Return uncalibrated readings, never built-in calibrated line confidence. |
| `analogReadResolution` | Convert readings consistently to the selected resolution. |
| `millis`, `micros` | Unsigned simulated time since sketch restart, not wall time. |
| `delay`, `delayMicroseconds` | Suspend the current call stack until its simulated deadline; retain outputs and continue motion. |
| `min`, `max`, `abs`, `constrain`, `map` | Define types, conversions, integer mapping behavior, and error cases; test them. |
| `Serial.begin`, `Serial.print`, `Serial.println` | Emit bounded timestamped text with supported numeric formatting. Do not sleep at physical baud rate unless explicitly modeled. |

ESP32 ADC documentation describes `analogRead()` as returning raw values and gives the default 12-bit range as 0–4095. Use that as the default simulated analog range; it is not a measurement of this user's sensor board. [Espressif ADC reference](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html)

### PWM profiles

Make the API profile explicit. In the 2.x profile, support the common `ledcSetup(channel, frequency, resolution)`, `ledcAttachPin(pin, channel)`, and `ledcWrite(channel, duty)` sequence. In the 3.x profile, support `ledcAttach(pin, frequency, resolution)` and `ledcWrite(pin, duty)`. Add `ledcAttachChannel` and `ledcWriteChannel` only with their actual documented semantics.

Do not guess whether the first argument to `ledcWrite` is a channel or pin. Espressif's migration guide documents the change and the removal of the old setup/attach APIs. [Migration guide](https://docs.espressif.com/projects/arduino-esp32/en/latest/migration_guides/2.x_to_3.0.html)

Store resolution per configured output and normalize duty using its valid range. Support `analogWrite` only against the selected core's documented behavior, not assumed AVR behavior. Validate initialization, pin/channel attachment, and parameter ranges. Unsupported fade, timer, or frequency features must produce a diagnostic. [LEDC reference](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html)

## 8. Sensor behavior: remove hidden assistance

The current `SpinCalibration.map()` returns a polarity-adjusted line score and detection flag using `surfaceAt()`. This is suitable for the existing built-in demonstration but must not be presented to a sketch as physical sensor output.

Create a distinct pipeline:

```text
Position and heading -> local physical reflectance -> raw IR response
                    -> configured electrical output -> GPIO/ADC read
```

The environment may use the mat layout to determine black versus white reflectance. The sketch must not receive the arena's preferred line color, nearest-route heading, course progress, or an automatically normalized line score through Arduino calls. On a combined arena, the sketch itself must handle polarity changes if it wants to follow both black and white lines.

The real sensor array's electrical output type has not been established. Provide two explicit simulation profiles:

1. **Digital comparator output**: each pin exposes HIGH or LOW from a fixed, configured comparator threshold and polarity. Sketch-level analog calibration cannot recover a continuous optical range from this output. An `analogRead` of a digital output may expose documented simulated rail endpoints, but never the hidden raw optical reading. Default comparator settings must be labeled assumptions.
2. **Simulated analog output**: each sensor exposes a continuous illustrative ADC value, enabling min/max calibration in the sketch. Label this profile as unconfirmed for the real board.

Make the selected profile visible and record it with runs. Examples should select and explain their intended profile. Do not silently switch profiles based on an API call.

Preserve separate visible RGB color and ambient-IR interference controls. Visible RGB hue alone must not be treated as a measured infrared response. In sketch mode, changing light intensity or ambient IR updates sensor readings while the sketch continues; it must not automatically pause, normalize readings, or calibrate. This is necessary to reproduce failure scenarios.

The red sensor LEDs should represent the configured sensor-board detection outputs. They must not claim to display an arbitrary threshold decision inside the user's sketch. Display raw values, comparator levels, and user variable watches separately.

## 9. Calibration belongs to the sketch

In Arduino sketch mode:

- Disable built-in auto-spin, `SpinCalibration.ready` start gates, and automatic threshold correction.
- Hide or disable built-in “Calibrate here” and “Recalibrate at start” actions with a short explanation: “Calibration is controlled by your sketch.”
- Do not inspect function names to infer calibration. A function named `calibrate()` is just a function. Execute it only when the sketch calls it.
- A sketch without calibration starts normally and may succeed or fail based on its logic.
- A sketch that spins must do so by driving the two motors. Do not substitute a scripted exact 360-degree animation.
- A timed spin may cover more or less than 360 degrees under the configured motor model. That is a useful simulation result, not a reason to silently correct its pose.
- Button-triggered calibration runs only when the sketch observes the button input.
- Use Serial output or watched variables to expose calibration progress and thresholds. Do not show “calibrated” merely because the car rotated.

Keep the current built-in calibration behavior in built-in mode.

## 10. Motion and motor-driver model

Extract a reusable motion integrator that accepts left and right wheel velocities, or motor outputs through a separate motor model. Keep controller decisions outside it.

Use the project's current coordinate convention consistently. Its existing integrator uses:

```text
forwardSpeed = (leftSpeed + rightSpeed) / 2
angularSpeed = (leftSpeed - rightSpeed) / wheelTrack
```

Integrate position, heading, and wheel travel using a fixed simulation step. Include tests for straight motion, reverse, left/right turns, and in-place rotation so mirrored signs cannot slip in.

Decode virtual TB6612 STBY, both direction inputs, and PWM into each motor's commanded state. Verify the driver's truth table against Toshiba's official TB6612FNG datasheet before implementing brake/coast behavior. Motor polarity is a configurable, visible installation assumption. STBY LOW must disable drive.

A first version may use a simple documented duty-to-speed relationship and a configurable maximum speed. If acceleration, deadband, braking, or asymmetry are modeled, expose the parameters and test their effect. Do not invent measured motor specifications.

In sketch mode:

- Never call the built-in PID controller to choose wheel speeds.
- Never call Dextron's route-following controller.
- Do not stop automatically after the built-in 1.5-second line-loss timeout. User recovery logic must be able to execute.
- Route proximity may update telemetry only; it must not steer or snap the car.
- Do not declare a successful lap solely from crossing a nearby segment after arbitrary placement. Mark partial runs and ambiguous progress appropriately.
- Stop at an arena boundary with an explicit simulator status rather than teleporting the car back onto the track.
- The existing “Car speed” control must not overwrite sketch PWM. Replace or relabel it as a motor-model parameter in code mode, or disable it.

## 11. Scheduling, delays, and responsiveness

Use one deterministic simulation clock for sketch execution, physics, sensor samples, and event inputs. Playback speed changes how quickly simulation time is presented, not control behavior at a given simulation timestamp.

Start with a documented scheduler quantum, for example 1 ms, and a bounded number of interpreted instructions per quantum. This is a simulation rate, not an ESP32 CPU-frequency emulation.

Within each quantum, execute a bounded instruction slice or stop at a sleep/deadline. Integrate motion under the resulting outputs and advance the clock according to a documented ordering. If modeling finer timestamps later, subdivide at output/sleep events. Keep the first version internally consistent and report timing resolution.

Critical requirements:

- `delay(1000)` keeps existing PWM active while one simulated second passes. It must not freeze the car.
- A busy loop polling `millis()` must yield at interpreter slice boundaries so time and physics can advance.
- A loop waiting for a button must allow button events to arrive.
- A long helper function or loop must be resumable without unwinding its locals or losing its program counter.
- Pause freezes both physics and the sketch clock, including pending delays. Resume continues the same call stack.
- Instruction-budget exhaustion yields execution. It is not automatically proof of a faulty sketch. A separate configurable watchdog can report a stuck program.
- Infinite loops and Serial floods must leave Pause and Stop responsive.
- Background-tab throttling must not cause a large catch-up jump. Pause on visibility loss, or use a clearly documented bounded catch-up policy.

On runtime errors, freeze the simulation and mark motor outputs disabled by the simulator. Preserve the last commanded values in diagnostics so the fault is understandable.

## 12. Lifecycle and drag-and-drop

Define states explicitly: `editing`, `validating`, `ready`, `running-setup`, `running-loop`, `paused`, `stopped`, `error`.

| Action | Required result |
| --- | --- |
| Validate | Parse and check the current draft without moving the car or executing setup. |
| First Run | Initialize globals, virtual pins and clock; run setup once, then loop. |
| Pause/Resume | Freeze/continue the current runtime without rerunning setup. |
| Stop | End execution, disable actuation, keep the editor and final pose. |
| Restart sketch | Reset globals, pins, pending calls and timer; rerun setup from the current pose. |
| Reset to course start | Stop the runtime and restore the course's start pose; do not silently resume. |
| Change controller mode | Stop the previous controller and clear pending worker ownership before activating the new one. |
| Change arena | Stop and reset pose; retain draft code. |
| Drag while paused | Move the physical pose, clear misleading trails/progress history, retain sketch variables and clock. |

For a paused sketch, moving the car does not magically clear its calibration arrays: those variables belong to the program. Explain that the user can Restart sketch to rerun setup or press the sketch's calibration button. Built-in mode may retain its existing calibration invalidation on movement.

Preserve direct drag-and-drop in Overview and Top down and the absence of a permanent “Select car” label. During drag, preview on the main thread; commit one pose update to the worker while paused. Never race a pose update against a running step.

## 13. OLED and library support

Do not silently stub out display libraries to make a sketch appear compatible. Start the core runner with Serial telemetry and explicitly reject unsupported display includes.

OLED support is a separate milestone after sensor/motor/timing execution works. Select an exact library API profile and implement a documented subset of its constructor, initialization, text, cursor, clearing, and display-update methods. A 128×64 pixel buffer can be mapped to the existing OLED mesh; preserve its blue/yellow regions.

Code mode must not overwrite a supported sketch's display output with the built-in status screen. If no display library is supported yet, identify the screen as simulator status rather than sketch-rendered content. Preserve the original `.ino`; do not strip display calls from it secretly.

Avoid advertising generic `Wire`, Adafruit SSD1306, U8g2, or QTRSensors support until the required method semantics and dependencies are implemented and tested. Record exact supported versions or API profiles.

## 14. Offline build

Bundle the worker separately into a classic self-contained script, then embed its source in the generated HTML and construct it from a Blob URL. Terminate obsolete workers and revoke Blob URLs at the appropriate lifecycle point. Ensure the bundled worker has no unresolved imports or runtime fetches.

Handle both localhost and `file://` startup. If the browser blocks worker creation, show the actual limitation; never execute submitted code unsafely on the UI thread as a fallback.

The generated HTML must contain its editor resources, runtime, worker source, samples, and textures. Extend the existing `</script>` escaping protection to embedded content. Test a sketch containing HTML-looking strings without letting them become markup.

## 15. Implementation sequence and acceptance gates

Deliver in these stages, keeping the app runnable after each stage:

1. **Baseline and physics separation.** Run existing tests; separate motion from controller decisions. Prove externally supplied motor commands move the car without PID or route assistance.
2. **Interpreter and diagnostics.** Implement tokenizer, parser, type/scoping rules, and resumable execution independently of Three.js. Invalid and unsupported programs fail with source locations.
3. **Virtual board and scheduler.** Add pin state, selected PWM profile, timing, Serial, and worker transport. Prove motors keep moving through delay and UI controls remain responsive in busy loops.
4. **Arena integration.** Connect raw sensors, code-driven motors, lighting updates, state controls, and Code panel. Run every arena using the user's program path.
5. **Calibration scenarios and examples.** Add the examples below, button interaction, variable watches, and mode-specific placement behavior.
6. **Offline and regression verification.** Validate the final HTML from a local file and localhost, preserve all build-viewer features, document supported syntax/APIs and limitations.
7. **Optional OLED/library milestone.** Add explicitly selected library adapters after the core release is verified. Do not delay or misrepresent core functionality behind cosmetic library stubs.

### Required examples

Provide commented, editable `.ino` examples using the actual GPIO mapping:

- Motor test: forward, stop, reverse, in-place turn, standby disable.
- Digital-sensor line follower without calibration.
- Analog-sensor follower with a fixed threshold and no calibration.
- Analog-sensor follower that records per-sensor minima/maxima during a motor-driven timed spin in setup.
- Button-triggered recalibration using CAL1, with CAL2 used for a documented stop/start action.

Calibration examples must reject inadequate measured contrast in their own code, compute their own thresholds, and report their results. Include matching examples for both PWM profiles or a clear conversion guide. State required sensor output profile next to each example.

### Required verification

| Scenario | Evidence needed |
| --- | --- |
| Both motors commanded off | Car remains still on every course. |
| Unequal PWM, reverse, standby | Motion and displayed pin/motor state agree with commands. |
| Delay with motors on | Pose changes during the delay; the next statement executes after its deadline. |
| `while (millis() - start < duration)` | Time advances and the loop exits; the UI remains responsive. |
| Setup called once | Pause/resume does not increment a setup counter; restart does. |
| No calibration function | Run starts without an injected spin or hidden calibration gate. |
| Calibration in setup | Motor-driven spin and threshold updates result from executed sketch statements. |
| Lighting change mid-run | Raw inputs change without injected pause or threshold repair. |
| Digital sensor profile | Analog reads do not expose unavailable continuous optical readings. |
| Combined black/white course | A sketch that cannot handle polarity changes is allowed to fail. |
| Dextron | A deliberately incorrect sketch goes off route; preset steering never rescues it. |
| Invalid/unsupported sketch | Clear line/column diagnostic and no execution. |
| 2.x versus 3.x PWM | Channel/pin interpretation is correct and profile mismatches are diagnosed. |
| Integer and scope behavior | Integer division, unsigned wrap, arrays, shadowing, short-circuiting, function returns, and local static persistence pass unit tests. |
| Infinite loop/Serial flood | Stop responds, buffers remain bounded, worker can be terminated. |
| Edit during run | Active program does not change; draft is visibly unapplied. |
| Repeated runs | No stale workers, messages, button presses, or accumulated listeners. |
| Drag while paused | Pose changes; sketch globals/time survive; explicit restart resets them. |
| Playback 1×/2×/4× | Equivalent states at equal simulated times for the same timestamped inputs. |
| Offline local HTML | Editor, worker, examples, and arena work without network requests. |

Do not write tests that only assert the presence of a button or copy the implementation. Use observable program, pin, timing, and motion results. Retain existing arena regressions.

Build from the workspace with:

```powershell
node design/robot-3d-source/build.mjs
node --test design/robot-3d-source/arena-physics.test.mjs design/robot-3d-source/arena-calibration.test.mjs design/robot-3d-source/arena-placement.test.mjs
```

Add explicit test commands for the new modules. Use the existing preview script for browser QA, then verify the generated local HTML separately. Stop the owned preview server after testing.

## 16. What SOL should return

Return the updated standalone HTML, readable source modules, passing relevant tests, a supported-language/API document, editable example sketches, and a brief explanation of known limitations. Distinguish automated tests from browser checks and hardware assumptions.

The feature is not complete if it only runs a hard-coded example, bypasses the submitted control logic, ignores calibration code, uses hidden route guidance, or claims arbitrary Arduino library compatibility.

## 17. Starter instruction to give SOL

> Implement the Arduino sketch simulator described in `D:/Vertex line following/design/ARDUINO-SIMULATOR-HANDOFF.md` in the existing LineMavericks project. Read the handoff and current source first. Work through its acceptance gates in order, keeping built-in mode working. The final HTML must run offline. The submitted sketch must control the virtual GPIOs and motors, and its calibration must be optional and executed only when its code calls it. Bypass built-in PID, automatic polarity correction, and Dextron route assistance in sketch mode. Reject unsupported syntax and APIs clearly. Complete the core milestones, examples, tests, and browser verification; document OLED/library support separately and do not claim unimplemented compatibility.
