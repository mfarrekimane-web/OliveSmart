# Socle couronnes et inventaire

L’onglet **Couronnes et carte** fonctionne avec une photo d’exemple, des ellipses de démonstration et une parcelle GeoJSON fictive. Le GeoJSON utilise des coordonnées WGS84 dans l’ordre longitude, latitude. La géométrie d’un arbre peut être absente en base si sa position n’a pas encore été déterminée.

## PostGIS

```bash
docker compose up -d --wait postgis
docker compose exec -T postgis psql -U olivesmart -d olivesmart -c '\dt'
```

Les identifiants par défaut correspondent à `.env.example`. Le script SQL crée les tables `parcelle` et `arbre` à l’initialisation d’un volume neuf. PostgreSQL est joignable sur `postgis:5432` depuis le réseau Compose.

## Contrat de segmentation

Le contrat proposé dans [segmentation.proto](segmentation.proto) garde les mêmes identifiants de parcelle et de job que le comptage. Le futur appel gRPC fournit une clé d’image et renvoie une clé de masque PNG dans MinIO. Le masque a le même repère pixel et les mêmes dimensions que l’image soumise au job. Les statuts asynchrones restent gérés au niveau du service de jobs.

L’interface utilise les exemples locaux pendant la préparation du traitement. Le contrat et le SQL servent de base au raccordement du worker et aux routes d’inventaire.

## Poids U-Net

Le notebook entraîne `smp.Unet` avec `encoder_name="resnet34"` et `classes=1`, puis exporte le dictionnaire de poids `unet_resnet34.pt`. Conserver les poids en local sous `modeles/unet_resnet34.pt`.

L’inférence CPU utilise la normalisation ImageNet et le seuil du notebook. Depuis la racine, dans un environnement Python disposant des dépendances de `segmentation/requirements.txt` :

```bash
python segmentation/predict.py tuile-512.png masque.png
python segmentation/predict.py photo-aerienne.jpg masque-photo.png --photo
```

Avec `--photo`, l’image est traitée à demi-résolution par tuiles. Les bords sont complétés si nécessaire. Le PNG final retrouve les dimensions de la photo et contient les valeurs 0 et 255. Ce traitement local prépare le raccordement au worker gRPC.
