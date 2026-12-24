# Worker de classification des variétés

## Modèle

Placez `olivesmart_varietes_ensemble.joblib` dans `modeles/varietes/` à la racine du dépôt. Ce dossier est exclu de Git : partagez le modèle avec l'équipe hors Git. Le conteneur le lit à `/models/olivesmart_varietes_ensemble.joblib`.

## Construire l'image

Depuis la racine du dépôt :

```sh
docker build -t olivesmart-varietes:local ./varietes
```

## Lancer le worker

```sh
docker run --rm \
  -p 50053:50053 \
  -v "$(pwd)/modeles/varietes:/models:ro" \
  -v olivesmart-hf-cache:/cache \
  olivesmart-varietes:local
```

Le port gRPC `50053` est publié sur l'hôte. Le modèle est monté en lecture seule et le volume `/cache` conserve les téléchargements Hugging Face entre les lancements.

## Bloc de service à proposer pour `compose.yaml`

```yaml
  varietes-worker:
    build:
      context: ./varietes
      dockerfile: Dockerfile
    ports:
      - "50053:50053"
    volumes:
      - ./modeles/varietes:/models:ro
      - varietes-hf-cache:/cache
```

Déclarer aussi le volume nommé au niveau racine de `compose.yaml` :

```yaml
volumes:
  varietes-hf-cache:
```
