#include "esp_camera.h"
#include <WiFi.h>
#include "esp_http_server.h"
#include <TinyGPS++.h>
#include <HTTPClient.h>

// Fix conflit sensor_t entre esp_camera et Adafruit_Sensor
#define sensor_t adafruit_sensor_t
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <DHT_U.h>
#undef sensor_t

// ================= DHT22 =================
#define DHTPIN 21
#define DHTTYPE DHT22
DHT dht(DHTPIN, DHTTYPE);

TinyGPSPlus gps;
HardwareSerial SerialGPS(2);

const char* WIFI_SSID = "NOM_DU_WIFI";
const char* WIFI_PASS = "MOT_DE_PASSE";

#define CAM_PIN_PWDN    -1
#define CAM_PIN_RESET   -1
#define CAM_PIN_XCLK    45
#define CAM_PIN_SIOD     1
#define CAM_PIN_SIOC     2
#define CAM_PIN_Y9      48
#define CAM_PIN_Y8      46
#define CAM_PIN_Y7       8
#define CAM_PIN_Y6       7
#define CAM_PIN_Y5       4
#define CAM_PIN_Y4      41
#define CAM_PIN_Y3      40
#define CAM_PIN_Y2      39
#define CAM_PIN_VSYNC    6
#define CAM_PIN_HREF    42
#define CAM_PIN_PCLK     5

static httpd_handle_t stream_httpd = NULL;
static httpd_handle_t camera_httpd = NULL;

#define PART_BOUNDARY "123456789000000000000987654321"
static const char* STREAM_CONTENT_TYPE = "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char* STREAM_BOUNDARY = "\r\n--" PART_BOUNDARY "\r\n";
static const char* STREAM_PART = "Content-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

// ================= JPEG SNAPSHOT HANDLER (port 80 /jpg) =================
static esp_err_t jpg_handler(httpd_req_t* req) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
        httpd_resp_send_500(req);
        return ESP_FAIL;
    }
    httpd_resp_set_type(req, "image/jpeg");
    httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
    httpd_resp_set_hdr(req, "Cache-Control", "no-cache");
    esp_err_t res = httpd_resp_send(req, (const char*)fb->buf, fb->len);
    esp_camera_fb_return(fb);
    return res;
}

// ================= STREAM HANDLER (port 81) =================
static esp_err_t stream_handler(httpd_req_t* req) {
    camera_fb_t* fb = NULL;
    char part_buf[64];
    esp_err_t res;

    res = httpd_resp_set_type(req, STREAM_CONTENT_TYPE);
    if (res != ESP_OK) return res;
    httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
    httpd_resp_set_hdr(req, "Cache-Control", "no-store, no-cache, must-revalidate, pre-check=0, post-check=0, max-age=0");
    httpd_resp_set_hdr(req, "Pragma", "no-cache");

    res = httpd_resp_send_chunk(req, STREAM_BOUNDARY, strlen(STREAM_BOUNDARY));
    if (res != ESP_OK) return res;

    while (true) {
        fb = NULL;
        for (int attempt = 0; attempt < 10 && fb == NULL; attempt++) {
            fb = esp_camera_fb_get();
            if (!fb) vTaskDelay(pdMS_TO_TICKS(10));
        }

        if (!fb) {
            Serial.println("Frame timeout — skipping");
            httpd_resp_send_chunk(req, STREAM_BOUNDARY, strlen(STREAM_BOUNDARY));
            continue;
        }

        size_t hlen = snprintf(part_buf, sizeof(part_buf), STREAM_PART, fb->len);

        res = httpd_resp_send_chunk(req, part_buf, hlen);
        if (res != ESP_OK) { esp_camera_fb_return(fb); break; }

        res = httpd_resp_send_chunk(req, (const char*)fb->buf, fb->len);
        esp_camera_fb_return(fb);
        if (res != ESP_OK) break;

        res = httpd_resp_send_chunk(req, STREAM_BOUNDARY, strlen(STREAM_BOUNDARY));
        if (res != ESP_OK) break;

        vTaskDelay(pdMS_TO_TICKS(33));
    }

    return res;
}

// ================= INDEX HANDLER =================
static esp_err_t index_handler(httpd_req_t* req) {
    const char* html =
        "<!DOCTYPE html><html><head><title>ESP32 Cam</title>"
        "<style>body{margin:0;background:#111;display:flex;flex-direction:column;"
        "align-items:center;justify-content:center;height:100vh;color:#0af;"
        "font-family:sans-serif;}"
        "img{max-width:100%;max-height:85vh;border:2px solid #0af;}"
        "a{color:#0af;margin:8px;}</style></head><body>"
        "<img src='http://ADRESSE_ESP32:81/stream' />"
        "<a href='http://ADRESSE_ESP32/jpg'>Single snapshot (test)</a>"
        "</body></html>";
    httpd_resp_set_type(req, "text/html");
    return httpd_resp_send(req, html, strlen(html));
}

// ================= START SERVERS =================
void startCameraServer() {

    httpd_config_t cfg1   = HTTPD_DEFAULT_CONFIG();
    cfg1.server_port      = 80;
    cfg1.stack_size       = 8192;
    cfg1.ctrl_port        = 32768;
    cfg1.max_open_sockets = 4;

    httpd_uri_t index_uri = { .uri="/",    .method=HTTP_GET, .handler=index_handler, .user_ctx=NULL };
    httpd_uri_t jpg_uri   = { .uri="/jpg", .method=HTTP_GET, .handler=jpg_handler,   .user_ctx=NULL };

    if (httpd_start(&camera_httpd, &cfg1) == ESP_OK) {
        httpd_register_uri_handler(camera_httpd, &index_uri);
        httpd_register_uri_handler(camera_httpd, &jpg_uri);
        Serial.println("Port 80 OK");
    }

    httpd_config_t cfg2   = HTTPD_DEFAULT_CONFIG();
    cfg2.server_port      = 81;
    cfg2.stack_size       = 8192;
    cfg2.ctrl_port        = 32769;
    cfg2.max_open_sockets = 2;

    httpd_uri_t stream_uri = { .uri="/stream", .method=HTTP_GET, .handler=stream_handler, .user_ctx=NULL };

    if (httpd_start(&stream_httpd, &cfg2) == ESP_OK) {
        httpd_register_uri_handler(stream_httpd, &stream_uri);
        Serial.println("Port 81 OK");
    }
}

// ================= CAMERA INIT =================
bool initCamera() {
    esp_camera_deinit();
    delay(100);

    camera_config_t config;
    config.ledc_channel = LEDC_CHANNEL_0;
    config.ledc_timer   = LEDC_TIMER_0;
    config.pin_d0       = CAM_PIN_Y2;
    config.pin_d1       = CAM_PIN_Y3;
    config.pin_d2       = CAM_PIN_Y4;
    config.pin_d3       = CAM_PIN_Y5;
    config.pin_d4       = CAM_PIN_Y6;
    config.pin_d5       = CAM_PIN_Y7;
    config.pin_d6       = CAM_PIN_Y8;
    config.pin_d7       = CAM_PIN_Y9;
    config.pin_xclk     = CAM_PIN_XCLK;
    config.pin_pclk     = CAM_PIN_PCLK;
    config.pin_vsync    = CAM_PIN_VSYNC;
    config.pin_href     = CAM_PIN_HREF;
    config.pin_sccb_sda = CAM_PIN_SIOD;
    config.pin_sccb_scl = CAM_PIN_SIOC;
    config.pin_pwdn     = CAM_PIN_PWDN;
    config.pin_reset    = CAM_PIN_RESET;
    config.xclk_freq_hz = 20000000;
    config.pixel_format = PIXFORMAT_JPEG;
    config.frame_size   = FRAMESIZE_QVGA;
    config.jpeg_quality = 12;
    config.fb_count     = 2;
    config.fb_location  = CAMERA_FB_IN_PSRAM;
    config.grab_mode    = CAMERA_GRAB_LATEST;

    esp_err_t err = esp_camera_init(&config);
    if (err != ESP_OK) {
        Serial.printf("Camera init failed: 0x%x\n", err);
        return false;
    }

    sensor_t* s = esp_camera_sensor_get();
    Serial.printf("Sensor PID: 0x%04X\n", s->id.PID);
    s->set_framesize(s, FRAMESIZE_QVGA);
    s->set_vflip(s, 1);
    s->set_hmirror(s, 0);
    s->set_brightness(s, 1);
    s->set_saturation(s, 0);

    Serial.println("Warmup...");
    for (int i = 0; i < 3; i++) {
        camera_fb_t* f = esp_camera_fb_get();
        if (f) {
            Serial.printf("  Frame %d OK — %d bytes\n", i+1, f->len);
            esp_camera_fb_return(f);
        } else {
            Serial.printf("  Frame %d FAILED\n", i+1);
        }
        delay(100);
    }
    return true;
}

// ================= WIFI =================
void connectWiFi() {
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    WiFi.setSleep(false);
    Serial.print("Connecting WiFi");
    while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
    Serial.printf("\nWiFi OK!\n");
    Serial.printf("  Viewer   : http://%s/\n",         WiFi.localIP().toString().c_str());
    Serial.printf("  Stream   : http://%s:81/stream\n", WiFi.localIP().toString().c_str());
    Serial.printf("  Snapshot : http://%s/jpg\n",       WiFi.localIP().toString().c_str());
}

// ================= SETUP =================
void setup() {
    Serial.begin(115200);
    SerialGPS.begin(9600, SERIAL_8N1, 44, 43);

    Serial.println("=== GPS LOCALISATION ===");
    Serial.println("En attente du signal GPS...");

    delay(1000);
    Serial.println("\n=== BOOT ===");
    Serial.printf("PSRAM: %s — %d bytes\n", psramFound() ? "FOUND" : "NOT FOUND", ESP.getPsramSize());

    // ================= DHT22 INIT =================
    dht.begin();
    Serial.println("DHT22 initialisé");

    if (!initCamera()) {
        Serial.println("HALTED");
        while (true) delay(1000);
    }

    connectWiFi();
    startCameraServer();
    Serial.println("=== READY ===");
}

// ================= LOOP =================
void loop() {

    // Lire données GPS
    while (SerialGPS.available()) {
        char c = SerialGPS.read();
        gps.encode(c);
    }

    double lat = 0.0;
    double lng = 0.0;

    static unsigned long lastPrint = 0;

    if (millis() - lastPrint >= 2000) {

        lastPrint = millis();

        // ================= LECTURE DHT22 =================
        float h = dht.readHumidity();
        float t = dht.readTemperature();

        if (isnan(h) || isnan(t)) {
            Serial.println(F("Échec de lecture du capteur DHT22 !"));
        } else {
            Serial.print(F("Humidité: "));
            Serial.print(h);
            Serial.print(F(" %\tTempérature: "));
            Serial.print(t);
            Serial.println(F(" °C"));
        }

        // ================= GPS VALIDE =================
        if (gps.location.isValid()) {

            lat = gps.location.lat();
            lng = gps.location.lng();

            Serial.println("==========================");
            Serial.print("Latitude  : "); Serial.println(lat, 6);
            Serial.print("Longitude : "); Serial.println(lng, 6);
            Serial.print("Satellites: "); Serial.println(gps.satellites.value());
            Serial.print("Altitude  : "); Serial.print(gps.altitude.meters()); Serial.println(" m");
            Serial.print("Vitesse   : "); Serial.print(gps.speed.kmph()); Serial.println(" km/h");
            Serial.print("Google Maps: https://maps.google.com/?q=");
            Serial.print(lat, 6); Serial.print(","); Serial.println(lng, 6);
            Serial.println("==========================");

        } else {

            Serial.print("Pas de signal... Satellites visibles: ");
            Serial.println(gps.satellites.value());

            if (millis() > 10000 && gps.charsProcessed() < 10) {
                Serial.println("ERREUR: Aucune donnée GPS reçue !");
                Serial.println("Vérifiez le câblage.");
            }
        }

        // ================= ENVOI HTTP (GPS + DHT22) =================
        if (WiFi.status() == WL_CONNECTED) {

            HTTPClient http;

            String server = "http://ADRESSE_DU_PC:5000/gps";

            String postData =
                "lat="    + String(lat, 6) +
                "&lng="   + String(lng, 6) +
                "&sat="   + String(gps.satellites.value()) +
                "&speed=" + String(gps.speed.kmph()) +
                "&alt="   + String(gps.altitude.meters()) +
                "&temp="  + (isnan(t) ? String("null") : String(t, 2)) +
                "&hum="   + (isnan(h) ? String("null") : String(h, 2));

            http.begin(server);
            http.addHeader("Content-Type", "application/x-www-form-urlencoded");

            int httpResponseCode = http.POST(postData);

            Serial.print("HTTP Response: ");
            Serial.println(httpResponseCode);

            http.end();
        }
    }

    delay(100);
}