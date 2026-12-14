// Simulated analog input. Start on the black line and compare S0 through S4.
const int IR[5] = {25, 26, 27, 14, 12};

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  for (int i = 0; i < 5; i++) {
    pinMode(IR[i], INPUT);
  }
  Serial.println("ms,S0,S1,S2,S3,S4");
}

void loop() {
  Serial.print(millis());
  for (int i = 0; i < 5; i++) {
    Serial.print(',');
    Serial.print(analogRead(IR[i]));
  }
  Serial.println();
  delay(500);
}
