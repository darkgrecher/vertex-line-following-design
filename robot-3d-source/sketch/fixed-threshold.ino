// Simulated analog, dark line on a white mat. Set a threshold for your lighting.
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

void follow() {
  int sum = 0, count = 0;
  for (int i = 0; i < 5; i++) {
    if (analogRead(IR[i]) < 2400) {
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

void setup() { motorSetup(); }
void loop() {
  follow();
  delay(5);
}
