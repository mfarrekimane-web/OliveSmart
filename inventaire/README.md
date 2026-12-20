# Inventaire des parcelles et des arbres

Démarrer le service depuis la racine du dépôt. Compose démarre aussi PostGIS et le MinIO commun. Le worker de comptage peut tourner séparément.

```bash
docker compose up --build -d orchard-inventory-service
```

Le service écoute sur `127.0.0.1:8082`. Vite redirige `/api/inventory` vers ce port. Les routes de développement restent sur la machine locale. Le raccordement de leur contrôle d’accès appartient à la passerelle.

Le Compose construit MinIO Community depuis sa version source officielle. Le premier démarrage avec `--build` télécharge les dépendances Go. Le comptage et l’inventaire utilisent le même service, les mêmes identifiants Compose et le bucket défini par `OLIVESMART_MINIO_BUCKET`.

## Essai avec un arbre sans position

```bash
base=http://127.0.0.1:8082/api/inventory/parcels/demo-j2
curl -fsS -X PUT "$base" -H 'Content-Type: application/json' -d '{"name":"Parcelle de test"}'
curl -fsS -X PUT "$base/trees/demo-arbre-01" -H 'Content-Type: application/json' -d '{"longitude":-5.5589,"latitude":33.8811}'
curl -fsS -X PUT "$base/trees/demo-arbre-02" -H 'Content-Type: application/json' -d '{}'
curl -fsS "$base/trees"
curl -fsS "$base/geojson"
```

Saisir `demo-j2` dans **Couronnes et carte**. La liste montre les deux arbres. Seul l’arbre localisé figure dans le GeoJSON et sur la carte. Pour ajouter un contour à la parcelle, fournir au premier appel un champ `geometry` GeoJSON de type `Polygon` ou `MultiPolygon`, en longitude puis latitude.

## Importer un comptage terminé

Créer la parcelle avec le même identifiant que dans le job d’Imane, puis remplacer `<jobId>` par l’UUID du job terminé.

```bash
curl -fsS -X POST "$base/counting-jobs/<jobId>"
```

L’inventaire lit `<jobId>/job.json` dans le même bucket MinIO que le comptage. Il vérifie la parcelle, le statut `COMPLETED` et le nombre de boîtes. Les arbres importés ont un identifiant déterministe `<jobId>:<numéro>` et une position absente. Relancer l’import du même job ne crée aucun doublon.
