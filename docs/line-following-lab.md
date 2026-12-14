# Lab · From sensor readings to steering

In about 20 minutes, measure the contrast seen by five infrared sensors, then test how steering responds to that input. Use a browser with WebGL and the [live simulator](https://darkgrecher.github.io/vertex-line-following-design/) or the standalone HTML from the [latest release](https://github.com/darkgrecher/vertex-line-following-design/releases/latest). The lab uses the virtual robot and runs without an Arduino board.

## 1. Measure the line and background

1. Open **Arena simulation**, then **Code**. Choose **Analog sensor logger**, click **Load example**, and confirm **Replace draft** if prompted. Save any existing work with **Save .ino** first.
2. Click **Use example arena** and **Run sketch**. The example sets **Simulated analog** and starts on the black solid line. The robot stays in place while it logs sensor data.
3. In **Serial Monitor**, copy a row from under `ms,S0,S1,S2,S3,S4`. Skip the bracketed timestamp that the monitor adds. `ms` is simulation time, and `S0` through `S4` are the 12-bit readings from left to right. Compare the middle sensor `S2` with `S0` and `S4`.
4. With the sketch still running, open **Lighting** and raise **Ambient IR interference** to **100%** with **All overhead lights** selected. Return to **Code** and copy a new row. Restore the original IR setting when done, then click **Stop**.

| Condition | S0 | S1 | S2 | S3 | S4 |
| --- | --- | --- | --- | --- | --- |
| Original ambient IR | | | | | |
| 100% ambient IR | | | | | |

At the default starting pose and lighting, the center sensor sees the dark line and reads lower than the two outer sensors. Raising ambient IR pushes the readings higher and can shrink the difference when the light channels saturate. Which threshold could distinguish the line from the background in your first row? Would you use the same threshold in your second row?

In one run, `S2` read `1314` at the default 35% ambient IR and `2758` at 100%. The outer sensor `S0` rose from `3642` to `4095`, the upper limit of the 12-bit scale. A threshold of `2400` identifies `S2` as dark in the first reading but misses it in the second. Compare with your own measurements at the same starting pose.

## 2. Test a steering change

1. In **Code**, choose **Digital follower · no calibration**. Click **Load example**, confirm replacement if prompted, and click **Use example arena** and **Run sketch**.
2. Choose the **Follow car** camera. Let the robot reach the first bend and note what happens. The sketch checks which sensors see the dark line and uses the average position of those sensors to set different left and right PWM duty cycles.
3. Click **Stop**. In the sketch editor, change `int turn = 35 * sum / count;` to `int turn = 0;`. Click **Use example arena** to return to the starting pose, then click **Run sketch**.
4. Compare how far each run gets. On the default starting pose, the original reaches the first bend and turns. The edited sketch gives both wheels the same commanded speed, drifts off the line, and stops before the bend. The sketch commands a stop if every sensor sees background or every sensor sees the line.

For a follow-up, restore the original sketch and change `35` to a different steering gain. Compare one change at a time from the same arena and lighting. If you run the lab in a class, club, or personal project, you can share what worked or which step was confusing through the [lab feedback form](https://github.com/darkgrecher/vertex-line-following-design/issues/new?template=lab-feedback.md).
