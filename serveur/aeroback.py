from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

# ================= STOCKAGE GPS =================
last_gps = {
    "lat": 0,
    "lng": 0,
    "sat": 0,
    "speed": 0,
    "alt": 0,
    "temp": None,
    "hum": None,
    "status": "Aucun signal GPS"
}

# ================= TEST GET =================
@app.route('/test', methods=['GET'])
def test():
    print("🔥 TEST GET fonctionne")
    return "OK"

# ================= RECEVOIR DONNÉES ESP32 =================
@app.route('/gps', methods=['POST'])
def receive_gps():

    print("\n🔥 POST /gps reçu")
    print("Form data:", request.form)

    global last_gps

    try:
        lat = float(request.form.get("lat", 0))
        lng = float(request.form.get("lng", 0))
        sat = int(request.form.get("sat", 0))
        speed = float(request.form.get("speed", 0))
        alt = float(request.form.get("alt", 0))
        temp_raw = request.form.get("temp", None)
        hum_raw  = request.form.get("hum",  None)
        temp = float(temp_raw) if temp_raw and temp_raw != "null" else None
        hum  = float(hum_raw)  if hum_raw  and hum_raw  != "null" else None

        last_gps.update({
            "lat": lat,
            "lng": lng,
            "sat": sat,
            "speed": speed,
            "alt": alt,
            "temp": temp,
            "hum": hum
        })

        # ================= SIGNAL CHECK =================
        if sat == 0 or lat == 0 or lng == 0:
            last_gps["status"] = "❌ Pas de signal GPS"
            print("❌ GPS NON DISPONIBLE")
            print(f"Temp  : {temp} °C")
            print(f"Hum   : {hum} %")

        else:
            last_gps["status"] = "✅ Signal GPS OK"
            print("===== GPS REÇU =====")
            print(f"Lat   : {lat}")
            print(f"Lng   : {lng}")
            print(f"Sat   : {sat}")
            print(f"Speed : {speed}")
            print(f"Alt   : {alt}")
            print(f"Temp  : {temp} °C")
            print(f"Hum   : {hum} %")

        return "OK", 200

    except Exception as e:
        print("❌ ERREUR:", e)
        return "ERROR", 400

# ================= GET DATA =================
@app.route('/latest', methods=['GET'])
def latest():
    print("📡 GET /latest appelé")
    return jsonify(last_gps)

# ================= START SERVER =================
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)