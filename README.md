# OliveSmart
Comptage des oliviers, segmentation des couronnes et identification des varietes.

## Comptage en local

1. Placez les poids dans `modeles/best.pt`, ou copiez `.env.example` en `.env` et indiquez le chemin des poids dans `OLIVESMART_WEIGHTS`. Pour ONNX, renseignez aussi `OLIVESMART_MODEL_FILENAME=best.onnx`.
2. À la racine, lancez `docker compose up --build -d`. Le Compose démarre le worker Python, MinIO, RabbitMQ et le service Spring Boot.
3. Lancez l’interface selon le [README du frontend](frontend/README.md) et ouvrez l’adresse affichée par Vite pour envoyer une photo.

Spring Boot reçoit la photo sur le port local 8081, la dépose dans MinIO et place le job dans RabbitMQ. Il le récupère ensuite, appelle le worker Python en gRPC sur `olive-vision-worker:50051` et enregistre le résultat dans MinIO. React interroge le service pour afficher le nombre d’arbres et leurs rectangles. Le port 8080 reste disponible pour Jenkins.

Consultez [l’état du worker](http://127.0.0.1:8000/health) et, au besoin, `docker compose logs tree-detection-service olive-vision-worker`. Le fichier des poids est monté en lecture seule. MinIO et RabbitMQ utilisent des identifiants locaux pour le développement et restent sur le réseau Docker. Le [README du worker](comptage/README.md) décrit le contrat gRPC et les tests directs.

## Couronnes et carte

L’onglet **Couronnes et carte** montre le masque d’exemple et une parcelle fictive sur Leaflet. Le [socle couronnes et inventaire](segmentation/README.md) décrit PostGIS, le contrat gRPC et le fichier des poids U-Net à récupérer.

## Pipeline Jenkins

Le fichier [Jenkinsfile](Jenkinsfile) récupère le dépôt, installe les dépendances React à partir de `package-lock.json`, compile TypeScript et React, puis archive `frontend/dist/`.

1. Dans **Manage Jenkins → Plugins**, vérifier que **NodeJS** est installé. Dans **Manage Jenkins → Tools**, ajouter une installation Node.js 24 et la nommer exactement **Node 24**.
2. Créer un projet **Pipeline** et choisir **Pipeline script from SCM**, puis **Git**.
3. Saisir `https://github.com/mfarrekimane-web/OliveSmart.git`, la branche `*/imane-mfarrek` et le chemin `Jenkinsfile`.
4. Cliquer sur **Build Now**. Dans **Console Output**, repérer les étapes de récupération, d’installation et de compilation. Les fichiers compilés apparaissent dans les artefacts du build réussi.
