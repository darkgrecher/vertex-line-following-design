# LineMavericks

**Explore an ESP32 line-following robot in 3D and test its Arduino sketches in your browser.**

[Launch the simulator](https://darkgrecher.github.io/vertex-line-following-design/) · [Download for offline use](https://github.com/darkgrecher/vertex-line-following-design/releases/latest) · [Arduino simulator guide](ARDUINO-SIMULATOR.md)

![LineMavericks showing the assembled ESP32 robot, its wiring, and the build controls](docs/linemavericks-preview.png)

[Watch the demo](https://darkgrecher.github.io/vertex-line-following-design/docs/linemavericks-demo.mp4) · [Try the guided lab](docs/line-following-lab.md) · [Changelog](CHANGELOG.md)

## Try it

1. In **Car build**, drag to orbit, click a component to inspect it, or use the separation sliders for an exploded view. Open **Connections** for the GPIO map and **Pin labels** for board diagrams.
2. Open **Arena simulation** and choose **Start run** to see the built-in controller drive the course. Try the solid and dashed tracks or adjust ambient infrared interference to explore how it affects the five sensors.
3. Open **Code** to try your own `.ino` sketch. For a ready-to-run example, select **Digital follower · no calibration**, then choose **Load example**, **Use example arena**, and **Run sketch**.

The sketch editor includes a Serial Monitor, virtual Bluetooth Serial, sensor and GPIO activity, and variable watches. The simulator models a fixed ESP32, TB6612FNG motor driver, and five-sensor robot with a supported subset of Arduino C++ and selected Arduino-ESP32 2.x and 3.x APIs. The [simulator guide](ARDUINO-SIMULATOR.md) covers the pin map, sample sketches, supported APIs, and simulation limits.

## Use it in a robotics lab

The [guided lab](docs/line-following-lab.md) walks students through measuring dark-line contrast, varying ambient IR, and changing steering behavior. It uses the bundled **Analog sensor logger** and **Digital follower** examples. If you try it in a class, club, or personal project, share your experience through the [lab feedback form](https://github.com/darkgrecher/vertex-line-following-design/issues/new?template=lab-feedback.md).

## Run offline

Download `line-following-car-3d.html` from the [latest release](https://github.com/darkgrecher/vertex-line-following-design/releases/latest) and open it in a current browser with WebGL enabled. The file contains the app, assets, and examples. If your browser restricts sketch workers opened from local files, use the localhost preview below.

## Build from source

Use Node.js 22 or later and run these commands from the repository root.

```sh
cd robot-3d-source
npm ci
npm run build
npm test
npm run preview
```

The build writes `line-following-car-3d.html` to the repository root. The preview serves it at `http://127.0.0.1:8123`. See the [architecture guide](docs/architecture.md) for the renderer, sketch worker, and simulation loop.

## Contributing

Open an [issue](https://github.com/darkgrecher/vertex-line-following-design/issues) for bugs or feature ideas. For simulator bugs, include your browser, the arena or sensor profile, and a small sketch that reproduces the issue. For pull requests, edit the source, run the tests, and rebuild the standalone HTML when the app changes. The [Build and test workflow](https://github.com/darkgrecher/vertex-line-following-design/actions/workflows/ci.yml) runs those checks on pushes to `main` and on pull requests.

## License

The original application code, example sketches, and written documentation use the [MIT License](LICENSE). Bundled Three.js retains its own MIT notice in the standalone HTML. Reference photos, diagrams, and other raster artwork are outside the project license.
