// Simulated analog. CAL1 starts calibration. CAL2 toggles driving.
// LineMavericks · Arduino-ESP32 3.x
const int PWMA = 2, AIN1 = 4, AIN2 = 16;
const int PWMB = 19, BIN1 = 18, BIN2 = 5;
const int STBY = 17;
const int IR[5] = {25, 26, 27, 14, 12};

void motorSetup() {
  pinMode(AIN1, OUTPUT);
  pinMode(AIN2, OUTPUT);
  pinMode(BIN1, OUTPUT);
  pinMode(BIN2, OUTPUT);
  pinMode(STBY, OUTPUT);
  digitalWrite(STBY, HIGH);
  ledcAttach(PWMA, 5000, 8);
  ledcAttach(PWMB, 5000, 8);
  for (int i = 0; i < 5; i++) pinMode(IR[i], INPUT);
}

void wheels(int left, int right) {
  digitalWrite(AIN1, left > 0);
  digitalWrite(AIN2, left < 0);
  digitalWrite(BIN1, right > 0);
  digitalWrite(BIN2, right < 0);
  ledcWrite(PWMA, constrain(abs(left), 0, 255));
  ledcWrite(PWMB, constrain(abs(right), 0, 255));
}

int threshold[5];
int low[5], high[5];
bool calibrated = false;

void calibrate() {
  calibrated = true;
  Serial.println("Measuring five sensor ranges");
  for (int i = 0; i < 5; i++) {
    low[i] = 4095;
    high[i] = 0;
  }
  // About one turn using the default 0.60 m/s motor model.
  // A different speed or polarity changes the actual rotation.
  wheels(70, -70);
  unsigned long start = millis();
  while ((unsigned long)(millis() - start) < 3400UL) {
    for (int i = 0; i < 5; i++) {
      int reading = analogRead(IR[i]);
      low[i] = min(low[i], reading);
      high[i] = max(high[i], reading);
    }
    delay(2);
  }
  wheels(0, 0);
  for (int i = 0; i < 5; i++) {
    if (high[i] - low[i] < 450) calibrated = false;
    threshold[i] = (low[i] + high[i]) / 2;
    Serial.print("Threshold: ");
    Serial.println(threshold[i]);
  }
  if (calibrated) Serial.println("Calibration complete");
  else Serial.println("Insufficient contrast. Place the car over a black line.");
}

void follow() {
  int sum = 0, count = 0;
  for (int i = 0; i < 5; i++) {
    if (analogRead(IR[i]) < threshold[i]) {
      sum += i - 2;
      count++;
    }
  }
  if (count == 0 || count == 5) {
    wheels(0, 0);
  } else {
    int turn = 35 * sum / count;
    wheels(115 + turn, 115 - turn);
  }
}

const int CAL1 = 32, CAL2 = 33;
bool enabled = false, last1 = false, last2 = false;

void setup() {
  Serial.begin(115200);
  motorSetup();
  pinMode(CAL1, INPUT_PULLUP);
  pinMode(CAL2, INPUT_PULLUP);
  Serial.println("Hold CAL1 to calibrate, then use CAL2 to drive");
}
void loop() {
  bool pressed1 = digitalRead(CAL1) == LOW;
  bool pressed2 = digitalRead(CAL2) == LOW;
  if (pressed1 && !last1) {
    enabled = false;
    calibrate();
  }
  if (pressed2 && !last2 && calibrated) enabled = !enabled;
  last1 = pressed1;
  last2 = pressed2;
  if (enabled && calibrated) follow();
  else wheels(0, 0);
  delay(20);
}
