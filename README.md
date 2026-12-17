# OliveSmart
Comptage des oliviers, segmentation des couronnes et identification des varietes.

## Worker de comptage avec Docker Compose

Le fichier [compose.yaml](compose.yaml) à la racine est le point de démarrage commun. Il déclare aujourd'hui `olive-vision-worker`. Ajoutez les futurs services sous la même clé `services`.

1. Placez le fichier `best.pt` dans `modeles/`, ou copiez `.env.example` en `.env` et indiquez le chemin local des poids avec `OLIVESMART_WEIGHTS`. Utilisez également `OLIVESMART_MODEL_FILENAME=best.onnx` si vous montez un modèle ONNX.
2. À la racine du dépôt, lancez `docker compose up --build -d`.
3. Ouvrez [http://localhost:8000/health](http://localhost:8000/health) pour vérifier le démarrage. Depuis Windows, le client gRPC utilise `127.0.0.1:50051`. Depuis un autre service du même Compose, utilisez `olive-vision-worker:50051`.

Le fichier des poids est monté en lecture seule. Les paramètres locaux sont ignorés par Git. Le contrat gRPC et les commandes de test sont documentés dans [comptage/README.md](comptage/README.md).
