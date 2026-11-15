// Motor test. Either sensor profile works. Place away from the edge.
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

void setup() {
  Serial.begin(115200);
  motorSetup();
  Serial.println("Forward");
  wheels(130, 130);
  delay(700);
  Serial.println("Stop");
  wheels(0, 0);
  delay(300);
  Serial.println("Reverse");
  wheels(-130, -130);
  delay(400);
  Serial.println("Turn in place");
  wheels(85, -85);
  delay(500);
  digitalWrite(STBY, LOW);
  Serial.println("Standby");
}
void loop() { delay(100); }
