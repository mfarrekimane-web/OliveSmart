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

## Démarrer avec le projet

`docker compose --profile varietes up --build -d` démarre le worker sur le réseau Docker et le rend accessible à la passerelle. `OLIVESMART_VARIETY_MODEL` permet d’utiliser une autre copie du fichier entraîné. Le conteneur s’arrête avec un message explicite si les poids sont absents.
