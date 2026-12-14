# Running an Arduino sketch in LineMavericks

Open `line-following-car-3d.html`, choose **Arena simulation**, then open **Code**. Paste a sketch or use **Open .ino**. **Expand editor** gives you more room. Select **Validate sketch** to check the supported language and click a diagnostic to jump to its location.

The Arena tabs and controls are on the left, and the sketch editor is on the right. Drag the narrow divider beside either panel to set its width. The buttons at the top of each panel collapse it and leave a tab on the edge to reopen it. You can also focus a divider and resize with the arrow keys. On smaller screens, one panel opens over the Arena at a time.

In **Virtual hardware**, select the Arduino-ESP32 API version used in your sketch. Choose the IR interface that matches the behavior you want to test. **Run sketch** activates the Arduino sketch controller and runs `setup()` followed by repeated calls to `loop()`. The Serial Monitor, sensor and GPIO activity, and variable watches show what happens during the run.

Pause before dragging the car. Resuming keeps the sketch’s variables, clock, and pending delays. **Restart sketch** starts from the current position with fresh variables and pins. **Reset** returns the car to the course start. Edits during a run apply when you restart. **Save .ino** saves the editor draft.

For a sketch with `#include <BluetoothSerial.h>` and a global declaration such as `BluetoothSerial SerialBT;`, run the sketch and wait for `SerialBT.begin("ESP32")` to execute. Open **Bluetooth Serial**, click **Connect virtual client**, and send the exact command your sketch expects, such as `F` for forward if that is how your sketch handles `F`. Turn on **Append newline** for sketches that expect a line terminator. Bluetooth replies appear in the Bluetooth panel, while `Serial` output appears in the Serial Monitor.

To try a supplied follower, choose an example, click **Load example**, then **Use example arena**. The samples follow a dark line on the black-solid course. Set the sensors to the profile listed below and keep the default motor polarity for the samples.

| Example | Sensor profile | What to look for |
| --- | --- | --- |
| [Motor test](robot-3d-source/sketch/motor-test.ino) | Either | Forward, stop, reverse, in-place turn, then standby |
| [Analog sensor logger](robot-3d-source/sketch/sensor-logger.ino) | Simulated analog | Prints a CSV header and all five raw readings at roughly half-second intervals while the car stays still |
| [Digital follower](robot-3d-source/sketch/digital-follower.ino) | Digital comparator, dark LOW | Drives using GPIO reads without a calibration routine |
| [Fixed threshold](robot-3d-source/sketch/fixed-threshold.ino) | Simulated analog | Uses a fixed raw threshold of 2400 |
| [Setup calibration](robot-3d-source/sketch/spin-calibration.ino) | Simulated analog | Spins under PWM and reports five thresholds before following |
| [Button calibration](robot-3d-source/sketch/button-calibration.ino) | Simulated analog | Hold CAL1 to calibrate. After calibration, hold CAL2 briefly to toggle driving. |

The calibration examples require enough contrast under all five sensors during the sweep. Start over a line with the sensor bar aligned to the route. In **Watch variables**, enter `calibrated, threshold[0], threshold[2]`. The timed turn is tuned to the sample speed of 0.60 m/s at full duty. Lighting changes during a run affect the sensor readings immediately at the next worker update. The sketch decides how to respond.

## Wiring and modeled hardware

| Connection | GPIO |
| --- | --- |
| Left motor PWMA, AIN1, AIN2 | 2, 4, 16 |
| Right motor PWMB, BIN1, BIN2 | 19, 18, 5 |
| TB6612 STBY | 17 |
| IR sensors S0 through S4, left to right | 25, 26, 27, 14, 12 |
| CAL1, CAL2 | 32, 33. Released HIGH, pressed LOW. |
| OLED SDA, SCL | 21, 22. The model renders simulator status on the OLED. |

- **Digital comparator** models a fixed threshold, default 2400, with configurable dark polarity. `analogRead()` on this profile returns the corresponding rail endpoint at the selected resolution. **Simulated analog** exposes the raw reflectance value instead. A binary read uses the same modeled comparator. The board’s actual output type and thresholds are unconfirmed.
- The default full-duty wheel speed is 0.60 m/s. Each wheel moves at its signed PWM fraction of that speed. STBY LOW disables both motors. Brake and stop states are shown in telemetry and have zero speed in this motion model. The motor model omits acceleration, inertia, battery drop, current, and mechanical slip. [Toshiba TB6612FNG datasheet](https://toshiba.semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf?did=10660&prodName=TB6612FNG)
- The fixed mat geometry is used to sample reflectance, including dashed gaps and polarity changes. Dextron route proximity is for telemetry. The sketch must choose how to steer through junctions and across changes in line color. Sketch-mode laps are unscored.

## Supported Arduino C++ subset

- Required entry points are `void setup()` and `void loop()`. The simulator supports named helper functions, scalar parameters and returns, numeric references such as `bool&`, forward declarations, block scope, shadowing, and local `static` variables. Parameters written as `int*` or `int[]` can use a matching fixed-size array from the caller. Indexing retains the caller’s array bounds.
- Supported types include `bool`, `char` (signed 8-bit), `byte`, Arduino integer types from 8 to 32 bits, `int8_t` through `uint32_t`, `float`, and `double`. Fixed-size one-dimensional arrays support indexed access and brace initialization, including size inference from a brace initializer. Numeric globals use zero initialization or compile-time numeric initializers.
- Supports `if/else`, `for`, `while`, `do/while`, `break`, `continue`, and `return`. Expressions support arithmetic, comparisons, short-circuit logic, bitwise operations and shifts, conditional expressions, assignment and compound assignment, increments, and numeric casts. Integer division truncates toward zero, narrowing and unsigned conversions use the declared width, and signed 32-bit arithmetic overflow becomes a runtime diagnostic. Keep side effects in separate statements when operand order could matter.
- Supports comments, `#include <Arduino.h>`, and object-like `#define` constants. Constants evaluate as complete expressions. Use ordinary `const` variables for portable C++ precedence. Basic Arduino `String` support includes initialization, assignment, print arguments, and `c_str()`. The simulator supports array-style parameters and `&variable` output arguments for `sscanf`. General pointer variables, pointer arithmetic, other `String` methods, user classes, templates, arbitrary headers, interrupts, tasks, direct registers, Wi-Fi, and OLED/I²C libraries are outside this release’s scope.
- Arduino IDE compilation remains the check for a physical ESP32. The simulator reports errors for unsupported constructs and checks runtime values as instructions execute.

## Supported APIs

| Area | Arduino calls |
| --- | --- |
| GPIO | `pinMode` (`INPUT`, `OUTPUT`, `INPUT_PULLUP`), `digitalRead`, `digitalWrite` on the modeled GPIO map |
| Sensors | `analogRead` on the five IR pins, `analogReadResolution` (1–16 bits, default 12) |
| Timing | `millis`, `micros`, `delay`, `delayMicroseconds` |
| Numeric helpers | `min`, `max`, `abs`, `constrain`, `map` |
| Serial | `Serial.begin`, `Serial.print`, `Serial.println`. Supports text, numeric values, integer bases BIN/OCT/DEC/HEX, and 0–12 floating decimal places. |
| Bluetooth Serial | One global `BluetoothSerial` object. Virtual client support covers `begin`, `end`, `available`, `peek`, `read`, `readStringUntil`, `setTimeout`, `hasClient`, `connected()` or `connected(0)`, `disconnect`, `print`, `println`, and single-byte or string `write`. |
| Numeric text input | `sscanf(input.c_str(), "%f %f %f %d", &kp, &ki, &kd, &speed)` scans decimal numbers. Supported formats are whitespace-separated `%f` and `%d` with matching `float` and `int` outputs. |
| ESP32 3.x PWM | `ledcAttach(pin, frequency, bits)`, `ledcWrite(pin, duty)`, and `analogWrite(pin, duty)`. Unconfigured `analogWrite` starts at 8 bits and 1 kHz. |
| ESP32 2.x PWM | `ledcSetup(channel, frequency, bits)`, `ledcAttachPin(pin, channel)`, and `ledcWrite(channel, duty)` |

To use the examples in the 2.x profile, replace `ledcAttach(PWMA, 5000, 8)` with `ledcSetup(0, 5000, 8)` followed by `ledcAttachPin(PWMA, 0)`. Do the same for PWMB using channel 1. Change `ledcWrite(PWMA, ...)` to `ledcWrite(0, ...)` and `ledcWrite(PWMB, ...)` to `ledcWrite(1, ...)`. The simulator tracks duty and resolution. It approximates frequency and does not model shared timers, fades, electrical edges, or every valid hardware frequency/resolution combination. [Espressif PWM reference](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html) · [Espressif 2.x to 3.x migration guide](https://docs.espressif.com/projects/arduino-esp32/en/latest/migration_guides/2.x_to_3.0.html) · [Espressif ADC reference](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html)

## Timing and limits

Bluetooth Serial uses a local virtual client with a 4,096-byte input queue. `readStringUntil` waits for its terminator or the configured timeout, which defaults to 1,000 simulated milliseconds between bytes. The terminator is consumed and excluded from the resulting string. The simulator supports local text input and output. Physical phone pairing, radio behavior, discovery, master mode, and callbacks remain outside its scope. [Espressif BluetoothSerial API](https://github.com/espressif/arduino-esp32/blob/master/libraries/BluetoothSerial/src/BluetoothSerial.h) · [Arduino-ESP32 Stream implementation](https://github.com/espressif/arduino-esp32/blob/master/cores/esp32/Stream.cpp)

Each simulated millisecond runs up to 128 interpreter steps, then advances wheel motion and refreshes the sensors. Time spent waiting in `delay()` leaves the outputs active. `micros()` advances in 1,000 µs increments. Sub-millisecond waits round up to one simulation step. GPIO writes separated by a slice boundary can briefly produce different left and right outputs. Higher playback rates request more simulated time per frame. Slow or throttled frames cap catch-up to keep controls responsive, and leaving the browser tab pauses a running sketch.

Limits are 128 KiB source, 24,000 tokens, 100 parser nesting levels, 1,024 entries per array, 32,768 live variable cells, 64 function calls on the stack, 32 pending worker requests, and a five-second worker response timeout. Serial buffers are capped at 65,536 characters and 2,000 writes per batch, with up to 2,000 displayed lines. Up to 20 globals or individual array elements can be watched. **Export run data** reads the current worker session and saves its sketch, configuration, elapsed time, and first 4,096 simulation input events. The JSON is intended for inspection and reproduction, and this release has no replay importer.

## Building and testing

Run from the repository root with Node.js 22 or later.

```sh
cd robot-3d-source
npm ci
npm run build
npm test
```

The build embeds the worker, examples, JavaScript, styles, and textures in the standalone HTML. If a browser restricts workers from local files, the existing `preview.mjs` serves the same file from localhost.
