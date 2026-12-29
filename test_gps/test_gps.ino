#include <TinyGPS++.h>

TinyGPSPlus gps;
HardwareSerial SerialGPS(2);
void setup() {
  Serial.begin(115200);
  SerialGPS.begin(9600, SERIAL_8N1, 44, 43); // RX=16, TX=17
  
  Serial.println("=== GPS LOCALISATION ===");
  Serial.println("En attente du signal GPS...");
}

void loop() {
  // Lire les données GPS
  while (SerialGPS.available()) {
    char c = SerialGPS.read();
    gps.encode(c);
  }

  // Afficher la position toutes les 2 secondes
  static unsigned long lastPrint = 0;
  if (millis() - lastPrint >= 2000) {
    lastPrint = millis();

    if (gps.location.isValid()) {
      double lat = gps.location.lat();
      double lng = gps.location.lng();

      Serial.println("==========================");
      Serial.print("Latitude  : ");
      Serial.println(lat, 6);
      Serial.print("Longitude : ");
      Serial.println(lng, 6);
      Serial.print("Satellites: ");
      Serial.println(gps.satellites.value());
      Serial.print("Altitude  : ");
      Serial.print(gps.altitude.meters());
      Serial.println(" m");
      Serial.print("Vitesse   : ");
      Serial.print(gps.speed.kmph());
      Serial.println(" km/h");
      Serial.print("Google Maps: ");
      Serial.print("https://maps.google.com/?q=");
      Serial.print(lat, 6);
      Serial.print(",");
      Serial.println(lng, 6);
      Serial.println("==========================");

    } else {
      Serial.print("Pas de signal... Satellites visibles: ");
      Serial.println(gps.satellites.value());
      
      // Diagnostic si aucune donnée reçue après 10 secondes
      if (millis() > 10000 && gps.charsProcessed() < 10) {
        Serial.println("ERREUR: Aucune donnée GPS reçue !");
        Serial.println("Vérifiez le câblage.");
      }
    }
  }
}