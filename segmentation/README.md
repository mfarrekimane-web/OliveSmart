# Socle couronnes et inventaire

L’onglet **Couronnes et carte** fonctionne avec une photo d’exemple, des ellipses de démonstration et une parcelle GeoJSON fictive. Le GeoJSON utilise des coordonnées WGS84 dans l’ordre longitude, latitude. La géométrie d’un arbre peut être absente en base si sa position n’a pas encore été déterminée.

## PostGIS

```bash
docker compose up -d --wait postgis
docker compose exec -T postgis psql -U olivesmart -d olivesmart -c '\dt'
```

Les identifiants par défaut correspondent à `.env.example`. Le script SQL crée les tables `parcelle` et `arbre` à l’initialisation d’un volume neuf. PostgreSQL est joignable sur `postgis:5432` depuis le réseau Compose.

## Service de segmentation

Le worker séparé `segmentation-worker` utilise le contrat [segmentation.proto](segmentation.proto). L’inventaire appelle son endpoint gRPC interne `segmentation-worker:50052` après validation du job de comptage. Le worker lit l’image depuis MinIO, exécute U-Net avec encodeur ResNet34 et écrit un masque PNG dans le même bucket. Le masque conserve le repère pixel et les dimensions de l’image. Le worker de comptage ne charge ni U-Net ni ses poids.

L’interface utilise les exemples locaux pendant la préparation du traitement. Le contrat et le SQL servent de base au raccordement du worker et aux routes d’inventaire.

## Poids U-Net

Le notebook entraîne `smp.Unet` avec `encoder_name="resnet34"` et `classes=1`, puis exporte le dictionnaire de poids `unet_resnet34.pt`. Conserver les poids en local sous `modeles/unet_resnet34.pt`. Compose monte ce fichier en lecture seule dans le conteneur Segmentation.

L’inférence CPU utilise la normalisation ImageNet et le seuil du notebook. Depuis la racine, dans un environnement Python disposant des dépendances de `segmentation/requirements.txt` :

```bash
python segmentation/predict.py tuile-512.png masque.png
python segmentation/predict.py photo-aerienne.jpg masque-photo.png --photo
```

Avec `--photo`, l’image est traitée à demi-résolution par tuiles. Les bords sont complétés si nécessaire. Le PNG final retrouve les dimensions de la photo et contient les valeurs 0 et 255. Ce traitement local prépare le raccordement au worker gRPC.
