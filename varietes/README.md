# Worker de classification des variétés

Le [guide du projet](../README.md) décrit la construction avec les poids intégrés (cible bundled) et le lancement par Compose sur varietes-worker:50053. Le contrôle de santé vérifie uniquement l’ouverture du port gRPC.

## Variante autonome avec modèles externes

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

## Mode CPU local

Le profil local `.git/olivesmart-cpu.yaml` limite l’inférence à `DINOv3L_6tuiles`, le meilleur modèle individuel du rapport (82,9 % d’accuracy), afin d’éviter l’épuisement mémoire observé lors du calcul complet de l’ensemble sur CPU. Le lancement Compose standard conserve l’ensemble complet. Le worker accepte `VARIETES_MEMBER` pour sélectionner explicitement un membre; sans cette variable, il utilise tous les membres du fichier `.joblib`.
