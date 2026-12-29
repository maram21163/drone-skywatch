# Drone SkyWatch

La partie embarquée et l’interface de suivi d’un drone de surveillance.

Projet de l’équipe SkyWatch, ESPRIT, 2025-2026.

![Le drone](images/drone.jpg)

## Fonctionnement

1. Une carte ESP32-S3 filme et diffuse la vidéo en Wi-Fi.
2. Elle lit la position du GPS, la température et l’humidité du DHT22, puis les envoie à un serveur Python.
3. L’interface AERO affiche la vidéo, la carte, le trajet et la télémétrie.

![Interface AERO](images/drone-interface.jpg)

Les flèches de l’interface déplacent le repère sur la carte. Elles ne pilotent pas le drone.

## Contenu

| Dossier | Rôle |
|---|---|
| `esp32_camera_gps/` | Programme de la carte : caméra, GPS, DHT22 |
| `test_gps/` | Essai du GPS seul |
| `serveur/` | Serveur Python (Flask) |
| `interface_aero/` | Interface web |
| `proteus/` | Schéma électronique |

Les programmes de reconnaissance faciale et les images de visages ne sont pas dans ce dépôt.

## Lancer le projet

1. `pip install flask flask-cors`, puis `python serveur/aeroback.py`
2. Avant de téléverser, remplacez dans le programme `NOM_DU_WIFI` et `MOT_DE_PASSE` par ceux de votre réseau. Remplacez `ADRESSE_DU_PC` et `ADRESSE_ESP32` par les adresses de votre réseau, dans le programme et dans `interface_aero/`.
3. Téléverser `esp32_camera_gps` sur une carte ESP32-S3 avec PSRAM.
4. Ouvrir `interface_aero/index.html`.

## Portfolio

Maquette 3D et autres projets : [portfolio de Maram Sallami](https://maram21163.github.io/maram-sallami-portfolio/#drone)
