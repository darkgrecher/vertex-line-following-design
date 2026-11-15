# Custom line-following car designer — implementation handoff

Prepared for GPT 6.1 SOL on 15 November 2026, following a read-only study of the existing LineMavericks project.

This document is a development specification. Writing it does not authorize application changes in the planning chat. In a development chat, the user can authorize implementation with the prompt in section 22.

## 1. Intended result

Extend **Car build** into an editor where users can design a two-wheel line-following robot, mount components, edit chassis plates, connect pins, save the project, and test that same design in **Arena simulation**.

The design must determine what the simulation does. Moving a sensor must move its sensing location. Rewiring a signal must change which GPIO receives it. Disconnecting a motor or power connection must affect operation. Decorative wires on top of the existing fixed hardware mapping do not meet this specification.

Retain the current photographed car as a template and preserve the current built-in demonstration. Retain standalone offline HTML delivery. Do not replace the application with a new framework, publish it, or introduce a remote service.

### Completion boundary

**Core release: implement stages 0–7.** This includes mechanical editing, editable connections, a deliberately bounded electrical model, design-driven Arduino simulation for the existing class of car, project files, examples, automated tests, and browser verification.

**Extensions: stages 8–10 are separately scoped follow-on releases.** They specify how to add ultrasonic, ToF, LiDAR, sketch-driven OLED graphics, and more advanced fabrication capabilities. A core implementation is not permission to claim these extensions work. The developer must list which components can be placed, electrically checked, and behaviorally simulated.

This division is intentional: the component catalog can grow without making the first release depend on arbitrary Arduino libraries or a general CAD/electrical simulator.

## 2. Existing project: inspect before changing it

Workspace: `D:/Vertex line following`

Sources: `design/robot-3d-source`

Generated application: `design/line-following-car-3d.html`

Existing documents: `design/ARDUINO-SIMULATOR.md` and `design/ARDUINO-SIMULATOR-HANDOFF.md`.

These findings describe the inspected version; confirm them against the actual checkout:

| File | Existing responsibility / integration concern |
| --- | --- |
| `model.js` | Builds the photographed robot using mostly fixed coordinates. Holds part groups, named terminal positions, selection, exploded views, wiring geometry, and the Arena clone. Extract factories rather than layering editing state onto this function. |
| `wiring.js` | Named endpoint pairs and explanatory wiring text. Useful migration input; currently not the runtime's connection authority. |
| `pinouts.js` | User-confirmed 38-pin ESP32 ordering and OLED order. Preserve physical labels and GPIO aliases. |
| `arena.js` | Arena lifecycle, cloned car, telemetry, placement, controller modes, lighting, and code integration. Currently assumes particular wheels, LEDs, and five sensors. |
| `arena-physics.js` | Arena geometry and differential drive; global constants include wheel track, radius, sensor spacing, and forward offset. Parameterize robot geometry without changing legacy defaults. |
| `arena-calibration.js` | Illustrative IR response and built-in spin calibration; several five-channel assumptions. Keep calibration mode-specific. |
| `arena-lighting.js` | Visible lighting and surface reflections. Preserve. |
| `arena-placement.js` | Paused drag placement and arena limits. Extend bounds to use custom robot footprint. |
| `arena-panels.js`, `arena.html`, `arena.css` | Left controls, separate right code editor, resizable/minimizable panels. Preserve this layout and interaction. |
| `sketch/board.js` | Fixed sensor GPIOs, motor pins, button assignments, and modeled board behavior. Replace fixed mapping with compiled design connections for custom cars. |
| `sketch/runtime.js` | Interpreter, sensors, motor motion, timing, and run state. Accept an immutable validated robot description. |
| `sketch/worker-entry.js`, `client.js`, `panel.js` | Worker boundary and editor integration. Retain run identity and stale-response protections. |
| `sketch/syntax.js`, `validate.js`, `interpreter.js`, `types.js` | Supported language subset. Preserve working String, references, array arguments, sscanf, and Bluetooth compatibility. |
| `build.mjs` | Embeds application, worker, assets, and examples into a single HTML. Edit sources, never the generated bundle by hand. |

Three.js is already installed locally; the inspected package version is 0.187.0. Three.js and esbuild currently resolve through `tmp/robot3d-build/node_modules`. Inspect available APIs in the installed version before using new controls. A dependency reorganization is not required for this feature.

No AGENTS.md was found in the workspace during the study; check again and follow any that now apply. Do not assume Git is initialized. Preserve unrelated work and establish a scoped backup or available version-control checkpoint before substantive edits.

## 3. Non-negotiable behavior

1. One saved design is authoritative for geometry, attachment relationships, connections, and simulation configuration. Rendered meshes are derived views.
2. Arduino sketch mode remains code-controlled. Never invoke built-in steering, Dextron route assistance, polarity inference, threshold calibration, or a calibration spin on its behalf.
3. Unsupported code, libraries, device protocols, and drive geometries produce explicit diagnostics. Do not silently stub sensor values or substitute another controller.
4. The existing photographed template and built-in demo remain accessible. Keep their historical approximations clearly separated from validated custom hardware.
5. Exact module variants matter. Preserve the supplied ESP32 38-pin ordering and OLED `GND, VCC, SCL, SDA` order. Do not label all visually similar boards as interchangeable.
6. Do not stretch purchased components arbitrarily. Their dimensions come from a catalog definition; only defined parameters may change. Chassis and perfboard dimensions are editable.
7. Every edit must have a reversible command, sensible selection behavior, and a visible result. A drag creates one undo entry, not hundreds.
8. A paused run retains its source and hardware snapshot. Applying a changed design requires explicit restart; it must not mutate an existing worker session silently.
9. Offline operation, keyboard access, existing panel resizing, and compact-screen usability are acceptance requirements.
10. Do not claim real-world electrical, optical, mechanical, or firmware accuracy beyond the implemented model and tests.

## 4. User experience

Keep **Car build** and **Arena simulation** as the primary navigation. In Car build, introduce **Inspect** and **Edit design**. Inspect retains the current explorer, component details, pinouts, and two separation sliders.

Edit design layout:

- Left collapsible/resizable panel: searchable component library and assembly tree.
- Center: 3D workspace, top/side/underside views, grid, scale, selection.
- Right collapsible/resizable panel: properties of selected item, mounting details, pin inspector, connection issues.
- Compact toolbar: Select, Move, Rotate, Wire, Chassis outline; undo/redo; save/open; test in Arena.

Use named tools to prevent dragging a component from orbiting the camera. Blank-space dragging or a documented alternate gesture may orbit. Disable camera orbit while a transform, wire, or outline edit is active. Escape cancels the current operation and restores the pre-drag state.

Provide drag-and-drop from the library, plus a keyboard-accessible **Add to design** alternative. Dropping a component shows a ghost preview and highlights the intended mount. Invalid drop targets explain the reason and do not commit placement.

Allow top and underside mounting; do not assume every part belongs on the upper deck. Use mounting offsets and orientation presets so the PCB does not intersect the chassis. Provide exact dimension/position entry in addition to mouse handles. Wheel placement uses a motor shaft attachment, not an arbitrary board surface.

Wire mode: click a labeled pin, then another pin. Show endpoint names before committing. Allow selecting/deleting wires, color changes, and editing bend points. Wires follow moved components. Crossing wires do not form a junction; only an explicit connection does. A flat wiring inspection view or endpoint list is useful where 3D occlusion makes selection difficult.

Do not add an always-visible selection label above every part. Use hover highlighting, a selection outline, and contextual properties. Match the existing arena's direct manipulation behavior.

Editing geometry while exploded is disallowed in core: entering Edit reassembles the display. Exploded offsets must never overwrite saved assembly transforms. Wires may be hidden in Inspect's exploded view with the existing explanation.

## 5. Data architecture and module boundaries

Introduce a serializable versioned **DesignDocument**, independent of Three.js and DOM objects. Suggested organization under `robot-3d-source/designer/`:

```text
document.js             schema, limits, validation, migrations
catalog.js              definitions, pin capabilities, support status
templates.js            photographed and electrically valid examples
commands.js             reversible edits and transactions
attachments.js          mount transforms and constraint checks
chassis.js              outline/hole validation and geometry data
view.js                 scene construction and incremental updates
interaction.js          selection, transforms, drag/drop, wiring
connections.js          electrical graph and dynamic switch contacts
power.js                supported supply and bias resolution
compile-robot.js        design -> immutable runtime description
io.js                   bounded JSON import/export
panel.js                catalog, properties, diagnostics
designer.css
*.test.mjs
```

Names are suggestions; preserve separation of responsibilities. Pure geometry/connection logic should be testable without a WebGL renderer.

Recommended document fields:

```text
schemaVersion, projectId, name, revision
units: "mm"
components[]:
  id, definitionId, definitionVersion, displayName
  parameters
  attachment: null | {parentId, mountId, childMountId}
  transform: {positionMm:[x,y,z], rotationQuaternion:[x,y,z,w]}
connections[]:
  id, a:{componentId,pinId}, b:{componentId,pinId}
  color, routePointsMm[]
padBonds[]:
  id, componentId, pinId, boardId, padId
solderBridges[]:
  id, boardId, padA, padB
simulation:
  driveProfile, explicitlySelectedRoles, electricalProfile
metadata:
  creation information, description
```

For attached components, transform is relative to the resolved parent mount and child mounting frame. For unattached components it is relative to the design root. Define the exact matrix multiplication order once. Avoid keeping both editable world coordinates and editable local coordinates as competing truths.

Catalog definitions include:

- Stable type/version ID, physical envelope, dimensions, geometry factory key.
- Allowed parameter ranges and defaults.
- Named mounting frames and supported attachment types.
- Unique physical pin IDs, local pin positions, label, GPIO alias where relevant, electrical role, voltage domain, and bus information.
- Internal connections such as the two legs on the same side of a tactile button, common ground pins, and modeled connector contacts.
- Behavior model ID and capabilities: `placement`, `electricalChecks`, `simulation`, `sketchAPI`.
- Provenance: measured, manufacturer drawing, or approximate. Do not invent precise mounting dimensions from photos.

Repeated GND labels need distinct physical pin IDs with documented internal connectivity. A GPIO number is not a physical header index. Multiple copies of the same module have different instance IDs.

Keep UI state (selection, panel width, camera, temporary drag state) outside the electrical design. Save optional view preferences separately. Save design revisions and source revisions separately.

Pad IDs are stable row/column addresses. A wire endpoint may reference a perfboard pad using that board instance ID and its pad ID as pinId; padBonds represent explicit soldered lead-to-pad contacts. Validate both forms against the same terminal registry. Wire bend points are in design-root coordinates; moving an endpoint updates the endpoint segments while preserving user-set intermediate points. A later route-following mode must be explicit.

## 6. Coordinates, attachments, and motion

Use millimeters throughout design storage. Convert to meters once at the runtime boundary. Use right-handed coordinates: design +X right, +Y up, -Z forward. Define runtime position at the midpoint of the driven-wheel axle projected onto the ground.

Current Arena heading convention: `heading = 0` travels toward world +X and increasing heading turns toward world +Z. Current angular velocity is `(leftSpeed - rightSpeed) / wheelTrack`. Preserve or consistently migrate this convention, with tests for turn direction.

For a robot-local point relative to the axle origin, let `f = -localZ` and `r = localX`, expressed in meters. At heading h:

```text
worldX = axleX + cos(h) * f - sin(h) * r
worldZ = axleZ + sin(h) * f + cos(h) * r
```

These equations apply after resolving all parent/mount transforms. Height and sensing direction must also be transformed. Add an explicit design-to-axle transform; remove custom-car dependence on the legacy `.094` model translation in arena.js.

Attachment rules:

- Parent graphs must be acyclic; dangling parents and recursive self-attachments are errors.
- A chassis move carries its children. A wheel attached to a motor shaft follows that motor.
- Deleting a parent offers delete descendants or detach children while preserving world placement. Core may choose one clearly explained behavior; implement undo atomically.
- Resizing a plate preserves valid mount relationships and reports out-of-bounds attachments. Do not quietly move parts to invented locations.
- Check component body clearance separately from intended mounting contacts. A PCB sitting on standoffs is valid; an embedded motor is not.
- Warn for unsupported/loose parts; require valid drive attachments before custom Arena runs.

Core drive profile: one ESP32, one supported two-channel driver, two independent geared motors, two driven wheels on a common transverse axle, and passive support. Motors have explicit shaft-axis and polarity metadata. Unsupported angled axles, steering cars, tracks, or four-motor layouts may be saved visually but cannot run under this profile.

Derive track from wheel contact centers and radius from wheel parameters. Use configured motor output RPM (after gearing) to calculate full-duty wheel speed: `2*pi*radius*RPM/60`. Do not use a fixed linear max speed that makes wheel-size edits physically irrelevant. Legacy mode may retain its previous max-speed rule. State that acceleration, load torque, slip, battery sag, and tipping are initially omitted.

## 7. Chassis and perfboard editing

Core supports flat plates with thickness, simple closed outlines, and nonintersecting through-holes/slots. Templates: rectangle, rounded rectangle, T shape, and custom polygon. In top view, users can add/move/delete outline vertices and set dimensions; numeric controls remain available.

Reject zero-area, self-intersecting, duplicate-edge, non-finite, and excessively complex geometry. Holes must be fully inside the plate and must not touch or intersect the perimeter or other holes. Reject invalid edits before replacing the last valid mesh. Clamp nothing silently.

Three.js Shape plus ExtrudeGeometry can render these plates. Collision and mounting tests must use the same outline data, including holes. A bounding box alone is insufficient for T-shaped plates and cutouts. Core may use documented conservative bounds for complex purchased parts.

Perfboard is a physical board with an isolated-pad grid, not a decorative texture with assumed electrical continuity. Set pitch, row/column count, board thickness, and permitted grid origins. Default 2.54 mm is an editable board profile value, not a rule for every board. Address pads by stable row/column IDs and map to positions. Prevent resizing from silently deleting wired pads; require resolving affected connections.

In core, electrical attachment of a lead to a pad requires an explicit pin-to-pad bond. Mechanical overlap alone does not solder it. Adjacent pads remain separate unless joined by a bridge. Wire-through-pad paths must participate in connectivity. Stripboard and breadboard may be deferred; do not mislabel perfboard as either.

Render pad grids efficiently using textures or instancing. Do not allocate a high-poly mesh and material for every hole in a large board.

## 8. Electrical behavior: bounded but real

Separate three concepts:

1. **Mechanical attachment:** where a part is mounted.
2. **Wire route:** how a visible cable bends in space.
3. **Electrical connectivity:** which terminals are connected.

Only the third determines signal paths. Changing a wire color or bend point must not change behavior.

Build nets from explicit wires, pad bonds, solder bridges, and known internal conductive contacts. Switches/buttons change connectivity according to state. Resistors are not zero-ohm joins. Regulators and converters are not wire joins between input and output. Separate physical grounding pins can be internally common only where the module definition establishes that.

### Supported electrical subset for core

- Ideal wires, connector contacts, isolated perfboard pads and bridges.
- Batteries with configured terminal voltage; a basic power-switch contact.
- Component supply availability and common-ground checks.
- Catalog-specific regulator/converter transfer rules over specified input ranges. A 7805 must not boost 3.7 V into 5 V.
- Digital outputs, inputs, pull-ups/pull-downs, and explicit external resistors used for supported biasing networks.
- Supported sensor analog outputs into supported ADC inputs.
- TB6612-style behavioral control/output stages and signed motor drive.

This is not a general SPICE solver. For unsupported resistor networks, mixed voltage sources, or analog feedback circuits, give an unsupported-topology diagnostic instead of calculating fictional behavior. A resistor divider or level shifter is usable only if an explicit tested model exists.

Use states such as HIGH, LOW, floating, contention, and unpowered internally. Never represent a floating/disconnected sensor as a plausible reflective-surface sample. In core, reading an unresolved input stops the sketch with a clear diagnostic unless a valid pull-up/down establishes a level. Stop or pause runtime on output contention or an invalid supply state; include affected pin/net names.

Pre-run checks should detect missing grounds, missing required supplies, reversed/shorted supplies, unsuitable voltage domains, input-only GPIO used as output, unavailable ADC capability, reserved flash pins, duplicate device addresses once buses are supported, and unsupported wiring topologies. Do not reject a two-output shared net merely on possible future use; check actual drive contention at runtime where necessary.

Validate power using per-module limits and cited datasheets, including module-level regulation/level-shifting where known. Do not infer a breakout board's permissible VCC from its sensor IC alone. Converters have declared input/output and capacity assumptions; do not simulate unlimited available power as an established hardware fact.

### Legacy power conflict

The photographed car has two parallel cells (3.7 V nominal, 4.2 V full) and a 7805 feeding a 5 V-only sensor array. The existing viewer already identifies this limitation. Preserve the photographed wiring without silently repairing it.

Keep a clearly labeled **Legacy demonstration — idealized power** option for the unchanged historical template. It can reproduce today's demonstration with its existing caveat. Custom cars use the validated electrical profile. Copying the photographed template into a custom project preserves its wires but requires fixing its invalid power design before a validated run.

Do not let an arbitrary imported project bypass custom validation by setting a legacy flag. The compatibility adapter applies only to the application's known unchanged legacy template; validate that identity/content before selecting it.

Provide a separate **Runnable starter** with a documented compatible supply arrangement, selected module definitions, and validated voltage domains. Choose a sensor profile whose output levels suit the ESP32, or add a supported level-interface model. Do not present the user's unconfirmed 5 V array as guaranteed 3.3 V-safe. Do not silently insert a converter into the user's photographed design.

Power-off custom cars must stop producing motor motion and valid sensor data; powered displays/LEDs reflect their own modeled supplies. The controller must not continue executing as though powered. Define cold restart when controller power returns. This may remain an idealized on/off model without brownout dynamics.

## 9. Component catalog for the core release

Implement reusable definitions and allow multiple instances, subject to supported simulation limits:

| Component | Core behavior |
| --- | --- |
| ESP-WROOM-32 38-pin development board | Exact supplied pin arrangement; currently supported Arduino APIs; design-driven GPIO routing |
| TB6612-type driver | Separate VM/VCC/GND, STBY, direction/PWM, and motor outputs |
| Gearmotor and wheel | Separate parts with shaft attachment, RPM/radius parameters, selectable polarity |
| Caster | Placement/support role; no powered drive |
| Reflectance sensor / array | Defined analog or comparator profile; configurable channel count within bounds; actual mount positions and direction |
| Battery, switch | Voltage profile and power connectivity |
| 7805 and supported power converter | Explicit bounded transfer behavior; invalid input diagnostic |
| Two-terminal resistor, tactile button | Supported bias network and switch contacts; preserve pull-up/pull-down semantics |
| OLED | Correct pins and placement; power behavior; simulator-status display clearly labeled as such |
| Perfboard, chassis plate, ruler/support, standoff | Mechanical structure; explicit pad connectivity for perfboard |
| JST-style connector | Explicit pin count and mating map; approximate housing if exact series is unknown |

Core OLED mode does not claim to execute Adafruit_SSD1306, U8g2, or arbitrary I2C display code. Preserve existing simulator-status rendering with a clear label and support status. Sketch-driven display output belongs to stage 9.

For reflectance sensors, distinguish analog, binary comparator, and RC-timed hardware. RC-timed libraries are not automatically compatible with analog/comparator models. Do not label a generic analog array as a specific commercial array without matching behavior.

Placeholder distance sensors are optional in core. If included, label them **Placement only — not simulated**, disable their run-dependent use with a clear diagnostic, and do not supply constant fake readings.

## 10. Compile the design into a robot simulation

Create a pure `compileRobot(design, catalog, profile)` function that returns either structured diagnostics or an immutable runtime description. It must resolve:

- Controller identity and physical-pin-to-GPIO aliases.
- Electrical graph, supply dependencies, dynamic contacts, and component behavior instances.
- Motor-driver connections, motor assignments, motor polarity and shaft relationships.
- Axle origin, wheel radii, track, supported drive geometry, and robot footprint.
- Each sensor instance/channel's location, orientation, sampling profile, and electrical output.
- Button roles and actual wiring; optional display bindings.
- Catalog/schema versions and a reproducible design revision identifier.

Do not derive runtime wiring from visible wire meshes, hardcoded part numbers, or component labels. Labels are editable. Stable IDs and definitions control behavior.

Replace `SENSORS`, `MOTORS`, `BUTTONS`, and `STANDBY` constants in custom mode with resolved connections. Distinguish intrinsic ESP32 pin restrictions from restrictions imposed by this particular circuit. GPIO25 must not remain permanently input-only merely because the old car used it for a sensor.

The worker receives only validated serializable data, not Three.js objects. Validate the description at the worker boundary too. Include hardware revision with source revision and run ID; reject stale snapshots after design changes. Include design/runtime configuration in exported run data so the simulation is reproducible.

Start / Test in Arena workflow:

1. Validate and compile the current design.
2. Show actionable errors with component/pin selection links.
3. Create an immutable hardware snapshot and corresponding car render.
4. Choose the existing built-in or sketch controller explicitly.
5. Start at a valid pose with the selected controller behavior.

Editing a design during a run creates a draft only. Show **Design changed — restart to apply**. Keep the Arena renderer and physics on the same active snapshot until restart. Never show a newly moved sensor while sampling its old location.

For the built-in controller, preserve the legacy template behavior exactly. For custom layouts, support only explicitly validated sensor arrangements and counts; explain unsupported arrangements. Do not infer a sensible controller for every possible assembly. The sketch controller may use any supported wiring/sensor layout regardless of whether the built-in controller supports it.

## 11. Sensor and motion sampling

Compute sensor positions from their attachments each time the robot pose changes. Arbitrary catalog instances must not depend on a five-element gain array or fixed S0–S4 UI.

For downward reflectance sensors, transform the sensing axis and intersect it with the arena plane. Use the defined working-distance range and spot footprint. Reject or flag wrong-facing/out-of-range sensing configurations; do not read a line underneath an upward-facing sensor. Establish a simple documented height/spot response model. Start with deterministic ideal sensing plus the existing illustrative ambient-IR model; add deterministic seeded noise only as a distinct configurable feature.

Keep optical truth, raw sensor output, comparator output, and sketch interpretation separate. The user's code decides which binary state means line, which thresholds to use, and when to calibrate. Sensor channels have stable identities even after an array is rotated; do not reorder pins automatically by screen position.

Visible light RGB is not a calibrated IR spectrum. Preserve separately adjustable ambient IR. For custom sensor profiles, document illustrative response parameters and avoid claiming exact competition-lighting prediction.

Use sensor footprint and robot bounds for placement and start-pose checks. Core remains a planar kinematic model with all supported wheels on a flat mat. Flag unsupported geometry rather than pretending a tilted car has accurate contact physics. Expanding a chassis changes footprint/clearance, not automatically mass or traction; make this limitation explicit.

## 12. Persistence, limits, and reliability

Use a versioned `.linecar.json` format. Include component versions, parameters, geometry, attachments, connections, and simulation profile. An optional sketch field may be included only if clearly documented; otherwise save `.ino` separately and keep its association explicit.

Import into a temporary document; fully validate before replacing the current design. Unknown definitions or schema versions produce a clear error; never drop components silently. If a visual-only preservation mode is later offered, it must disable simulation for unresolved components.

Validate finite numbers, quaternion normalization, unique IDs, valid references, allowed parameter keys, geometric limits, and resource counts. Do not execute script or HTML from project files. Use textContent for labels and diagnostics. No eval-based component definitions or arbitrary code in imported projects.

Suggested initial limits (adjust only with measured justification and documented tests): 200 component instances, 1,000 wires, 8,192 perfboard pads total, 256 vertices per outline, 64 holes per plate, 32 reflectance channels, and 5 MiB project JSON. Bound undo history by count and memory. Use deterministic IDs for fixtures, not random golden-test data.

Portable file save/open must work without accounts. Optional browser autosave should tolerate storage failure and show recoverable draft status. Do not rely solely on localStorage for file:// persistence.

Dispose replaced geometries/materials/textures and worker sessions. Reuse shared catalog geometry where safe. During dragging, update wire geometry at most once per animation frame. Avoid rebuilding the entire robot on every pointer event.

## 13. Stage 0 — baseline and implementation plan

Read the current source and existing handoffs; record working behavior and current limitations. Run existing tests and build before editing. Record pre-existing failures separately. Identify exact model and coordinate migration points.

Create a short progress checklist and implement in the order below. No full-app rewrite. Preserve source and generated output separation.

Acceptance: baseline captured; current offline bundle builds; legacy test results recorded; no unrelated files changed.

## 14. Stage 1 — design document and reusable model factories

Implement schema, catalog definitions, transforms, attachment validation, command history, import/export, and fixtures. Extract model factories from model.js into reusable definition-driven construction.

Represent the current photographed car as data. Keep the preserved legacy runtime adapter while new custom compilation is under development. Retain pin labels, OLED location, motors under the lower board, ruler below the board, rear supports, connectors, and existing layers/components separation.

Acceptance:

- Round-trip a saved photographed template without losing parts, endpoints, or transforms.
- Duplicate a motor or sensor without ID collisions.
- Undo/redo add, move, rotate, delete, and reattach correctly.
- Renderer and export use the same document; no separate mutable position cache becomes authoritative.
- Legacy Car build and Arena remain functional.

## 15. Stage 2 — mechanical editor and chassis

Implement library placement, transform tools, snap controls, numeric properties, attachment hierarchy, plate editor, perfboard parameters, collision/clearance feedback, and resizable/minimizable panels.

Acceptance:

- Place a motor underneath a plate and wheel on its shaft; move the plate and see all attached descendants follow.
- Resize a plate, create an L/T outline and a hole, and detect a component over empty space or a cutout.
- Invalid outlines revert without destroying the previous valid shape.
- Drag/rotate cancellation and undo restore exact placements.
- Reassemble/Explode does not change saved geometry.
- Keyboard add/select/edit/delete and exact numeric entry work without dragging.

## 16. Stage 3 — electrical editor and validation

Implement pin hit targets, wire creation/routing, net tracing, pad bonds/bridges, dynamic contacts, supported bias networks, power resolution, and structured diagnostics.

Acceptance:

- Route a sensor signal through two pads and a connector to a GPIO; removing a bridge disconnects the route.
- Touching/crossing wires and neighboring isolated pads do not connect.
- Moving components preserves endpoint identities and updates wire meshes.
- Detect missing ground, shorted supply, invalid regulator input, and incompatible signal voltage.
- Released/pressed button levels are resolved from actual pull-up/down wiring.
- A malformed project import leaves the open project intact.

## 17. Stage 4 — design-driven simulation

Parameterize drive geometry and sensor sampling; implement compileRobot and connect custom board behavior. Generate Arena geometry from the same compiled revision as the worker. Provide the Runnable starter and a changed-pin variant with a matching sketch.

Acceptance:

- Move one sensor from GPIO25 to GPIO26 on a nonconflicting fixture. A sketch reading GPIO25 no longer receives its samples; updating the sketch to GPIO26 restores them.
- Removing a required sensor connection produces an unresolved-input diagnostic, not historical samples.
- Swap motor connections and observe the corresponding changed motion.
- Disable STBY and observe zero motor speed; rewire STBY and require the new GPIO to drive it.
- Move a sensor physically and change the sampled line position; rotate it upward and receive an invalid-reading/configuration result.
- Change wheel radius with constant RPM and observe corresponding linear-speed change. Change track with constant wheel speeds and observe inverse turn-rate change.
- Disconnect battery/switch and observe correct power loss; restore power and cold restart as documented.
- A sketch without calibration never receives an automatic calibration spin. A calibration sketch spins only through its own motor outputs.

## 18. Stages 5–7 — integrate, harden, verify, deliver core

**Stage 5: product integration.** Finish dirty-state handling, save/open, errors that select the affected component/pin, dynamic sensor telemetry, current-run versus draft separation, and camera framing. Preserve Arena's left Drive/Lighting/Calibration/Code controls and separate right editor. Preserve drag-to-place the paused car.

**Stage 6: examples and automated verification.** Provide these fixtures with concise instructions and explicit hardware profile:

1. Photographed legacy template (with its power caveat).
2. Runnable custom two-wheel car and motor test.
3. Runnable follower with reassigned GPIOs.
4. Button-triggered calibration using actual bias wiring.
5. Perfboard/connector signal routing example.
6. Deliberately invalid wiring fixture for diagnostics tests.

Extend rather than delete current tests. Make tests behavioral; changing a hardcoded expected array to match new code is not enough. Add the independent cases in section 20.

**Stage 7: browser and delivery verification.** Build final HTML and test actual UI flows at desktop and narrow widths, including mouse drag, zoom/orbit, both mounting sides, pin selection, save/open, undo, run/restart, panel resize/collapse, and error recovery. Confirm no runtime console errors.

Use a local preview server for browser automation if file access is restricted. Verify direct file:// offline operation when the environment permits; otherwise explicitly report it unverified. Do not evade a browser policy restriction. Verify no mandatory network requests, preserve a useful fallback if the browser blocks workers, and document actual browser coverage.

Deliver core with a user guide, supported component/API table, limitations, example projects/sketches, test commands/results, and rebuilt standalone HTML. Do not describe placement-only parts as simulated or mark unexecuted browser checks as passed.

## 19. Extension stages: implementation specifications

### Stage 8 — distance sensing and arena obstacles

Start with editable box/cylinder obstacles and explicit perimeter walls; a painted arena border is not automatically a physical wall. Store obstacle transforms separately from the car. Ray queries must respect sensor placement, direction, height, min/max range, and obstacles. Model the robot's own chassis as an occluder where relevant; exclude the emitter's own housing from immediate self-hits.

Implement one supported ultrasonic module profile first. Define its trigger/echo protocol, no-hit timeout, detection-cone approximation, and units. Add the necessary Arduino timing API (such as bounded pulseIn support) with real simulated event scheduling. The current 1 ms interpreter slicing cannot accurately represent every short echo pulse; either add a tested finer device-event clock or clearly bound supported range/resolution. Do not fake an echo by returning a distance while bypassing the submitted trigger code.

Next implement one specifically named ToF breakout/profile. Support its required I2C behavior and a documented library/API subset, with device address changes and multiple-device conflicts. Choose the exact library/version before coding. The sensor IC and breakout supply requirements may differ.

Finally implement one named LiDAR class: begin with a single-point ranger or bounded 2D scanner, explicitly named. A 2D scanner requires angular resolution, scan rate, measurement time, range validity, and a documented stream format. Budget ray-query cost and cap scan points/rate. Do not label a single forward ray as a full scanning LiDAR.

Acceptance: reading changes with obstacle position and sensor orientation; no-hit/occlusion works; incorrect power/wiring fails; sketches consume readings through the documented protocol; calibration and steering remain entirely sketch-controlled. Do not reuse IR reflectance output as a distance reading.

### Stage 9 — I2C devices and sketch-driven OLED

Implement the minimum supported Wire API and bus transaction model, including multiple devices, addresses, ACK/NACK, invalid wiring, and timing approximation. Explicitly define supported ESP32 SDA/SCL pin remapping. Add a chosen SSD1306 command/framebuffer subset or a versioned supported library adapter.

Preserve two visibly distinct OLED modes: simulator-status preview and sketch-driven display. In sketch-driven mode, only submitted commands change the framebuffer. Missing library features are diagnostics; simulator telemetry must not impersonate sketch output.

If using a high-level library adapter instead of executing the original library, disclose it as an adapter and document supported methods/semantics. Never silently accept arbitrary includes. Add unit and browser tests for text/graphics output, I2C disconnection, power-off, and two devices sharing a bus.

### Stage 10 — fabrication and higher-fidelity mechanics

Add dimensioned 2D SVG/DXF plate export and/or STL only after units, holes, polygon validity, and manifold geometry are verified. Mark exports as approximate where catalog dimensions are approximate. Validate file dimensions using an independent reader before claiming fabrication readiness.

Assess a browser CAD kernel only when fillets, complex boolean solids, or STEP export are required. It is not necessary for the core flat-plate editor. A full rigid-body engine, traction, torque/load, battery sag, and suspension require new models and measured data; they are not automatic consequences of adding a physics library.

## 20. Required regression and acceptance tests

Use Node's built-in runner for pure logic. Keep tests deterministic. Include:

| Area | Independent expected behavior |
| --- | --- |
| Units | 100 mm attachment offset becomes 0.1 m in runtime, once only |
| Coordinates | A forward sensor at headings 0, pi/2, pi, 3pi/2 lands at independently calculated world positions |
| Attachments | Moving a parent updates descendants; reparenting preserves world pose when requested; cycles rejected |
| Outline | Concave plate accepted; bow-tie polygon, out-of-bounds hole, and intersecting holes rejected |
| Identity | Duplicates receive new instance IDs; physical GND pins remain separately selectable |
| Connectivity | Wire/bridge paths conduct; crossing wires and adjacent pads do not |
| Bias | Button with pull-up is HIGH released and LOW pressed; supported pull-down behaves oppositely |
| Faults | Floating input, opposing outputs, shorted supply, and missing ground produce distinct diagnostics |
| GPIO | Swapping a wire changes read source; hardware input-only restrictions remain; old circuit-specific reservations do not |
| Power | 7805 with insufficient input is invalid; converter behavior is bounded by its profile; switch opening disables supplied hardware |
| Drive | Equal positive wheel speeds go straight; opposite speeds rotate with the established sign; doubled track halves angular rate |
| Wheel size | At constant RPM doubled radius doubles ideal linear speed; wheel animation uses its own radius |
| Sensors | Mount translation/rotation changes samples; out-of-range/incorrectly facing sensors do not see invented lines |
| Multiple sensors | More/fewer than five supported channels work; stable channel-to-pin identity survives model rotation |
| Code authority | A zero-output sketch stays still; no-calibration sketch never auto-spins; Dextron route assistance never takes over |
| Run snapshots | Editing design does not change active worker/renderer; restart applies matching new revisions |
| Persistence | Save/open preserves full design and simulation behavior; invalid import does not overwrite a valid project |
| Legacy | Current photographed car, built-in courses, calibration, placement, wiring labels, Bluetooth and sketch compatibility remain functional |
| Offline | Final bundle contains required assets and worker; no runtime CDN dependency |

Use tolerances justified by the integrator for movement comparisons. Include at least one end-to-end fixture with a real changed wiring graph and a matching sketch; mocks that directly inject correct motor values cannot prove the feature.

Existing verification commands, run from workspace root:

```powershell
node design/robot-3d-source/build.mjs
node --test design/robot-3d-source/arena-physics.test.mjs design/robot-3d-source/arena-calibration.test.mjs design/robot-3d-source/arena-placement.test.mjs design/robot-3d-source/sketch/runtime.test.mjs
node design/robot-3d-source/preview.mjs
```

Add a checked-in test entry point or package script covering all new tests; document it. Do not depend on shell wildcard expansion differing between PowerShell and other shells. Preview uses localhost; stop only the server process started for verification.

Browser acceptance walkthrough:

1. Open photographed car and inspect pin labels, underside mounts, wires, both separation sliders.
2. Enter Edit on a copy; add plate, motor, wheel, sensor, perfboard, controller, and driver from the catalog.
3. Drag, rotate, mount underneath, cancel a drag, undo/redo, edit outline and hole.
4. Wire a signal through pads and connector; inspect its net; break and restore it.
5. Save and reopen; confirm placement and wiring, not just screenshot similarity.
6. Run Runnable starter, test rewired sketch, pause and reposition, restart with a changed design.
7. Confirm invalid connections identify the correct part/pin and prevent invalid execution.
8. Collapse/resize both builder panels and the existing Arena panels; use keyboard controls and narrow layout.
9. Review developer-console errors, offline behavior, and disposal during repeated edit/run cycles.

## 21. Documentation and honest completion report

Create `design/CUSTOM-CAR-DESIGNER.md` describing everyday workflows, file format, mounting, wiring, electrical limitations, and how design changes affect code. Update `ARDUINO-SIMULATOR.md` where runtime mappings/profiles change.

Every catalog item must disclose support separately for placement, electrical checks, and behavioral simulation. The completion report must state:

- Which stages are complete and which extension stages were not requested/implemented.
- Files and entry point, example projects, and how to run them.
- Actual automated test results and browser checks performed.
- Any unresolved failure, unsupported circuit/syntax/library, or simulation approximation.
- Whether direct file:// operation was verified or only localhost was tested.

Core completion means stages 0–7 and their acceptance tests are met. Do not call a visual editor complete if wiring still uses the old fixed GPIO mapping. Do not claim full Tinkercad/CAD/SPICE/ESP32-emulation parity.

Technical references consulted during the study (verify installed versions and specific hardware datasheets when implementing):

- Three.js object manipulation and snapping: https://threejs.org/docs/pages/TransformControls.html
- Outlines and holes: https://threejs.org/docs/pages/Shape.html
- Flat-shape extrusion: https://threejs.org/docs/pages/ExtrudeGeometry.html
- Optional future browser CAD tooling: https://replicad.xyz/
- Example of separating device pin definitions from simulation models: https://docs.wokwi.com/chips-api/getting-started (reference architecture only; no Wokwi dependency or offline integration is assumed)
- Example ToF device/interface: https://www.st.com/en/imaging-and-photonics-solutions/vl53l0x.html
- Reflectance sensing, mounting distance, and ambient IR: https://www.pololu.com/docs/0J12/all

## 22. Prompt to give GPT 6.1 SOL

Copy the following into a development chat with this workspace available:

```text
Read and implement the CORE RELEASE instructions in:
D:/Vertex line following/design/CUSTOM-CAR-DESIGNER-HANDOFF.md

Inspect the existing project and applicable instructions first. Complete stages
0–7, including examples, tests, documentation, and browser verification. Stages
8–10 are future specifications and are not part of this implementation request.

Preserve the existing photographed car, built-in Arena simulation, current
resizable side panels, Arduino sketch compatibility, and offline standalone
HTML delivery. Work in source files and rebuild the generated HTML.

Make geometry, attachments, and electrical connections authoritative for custom
car behavior. Do not implement decorative wiring backed by fixed GPIO mappings.
In Arduino sketch mode, the submitted code controls sensors, motors, and optional
calibration. Do not insert built-in steering or automatic calibration.

Implement the bounded electrical and drive profiles specified in the handoff.
Report unsupported hardware, syntax, libraries, and topologies clearly. Keep
legacy idealized-power demonstration separate from validated custom designs.

Proceed stage by stage, preserve unrelated work, and verify each integration.
At completion, report actual tests/browser checks and remaining limitations.
Do not publish the application or introduce a remote service.
```

After the core is complete, use a separate development request for each extension:

```text
Read design/CUSTOM-CAR-DESIGNER-HANDOFF.md and the completed core's actual
documentation/tests. Implement the next named extension only: [stage and
specific device or capability]. Inspect the current code first and preserve
all core acceptance tests and offline delivery.

Choose and document the exact device/module and supported library/API version
before implementation. Add end-to-end examples and tests proving that wiring,
device placement, and submitted sketch commands determine its behavior. Report
unsupported features and actual browser verification. Do not silently enable
unrelated extension stages or replace sketch-controlled behavior.
```

Replace the bracketed text with a concrete scope, for example: "Stage 8,
ultrasonic module support and arena obstacles." Complete that slice before
requesting ToF, scanning LiDAR, or advanced CAD.
