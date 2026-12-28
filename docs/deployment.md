# Déploiement local continu

Le frontend est compilé par Jenkins puis servi par Nginx dans le conteneur `frontend` sur `localhost:5173`. Nginx transmet les requêtes au service de comptage, à l'inventaire et à la passerelle. L'URL de retour Keycloak reste celle de l'interface locale.

## Ordre du pipeline

1. Jenkins récupère la révision Git.
2. Node installe les dépendances et compile React.
3. Le pipeline lance les groupes de tests, JaCoCo, l'analyse SonarQube et attend le Quality Gate.
4. Pour le job local Windows sur `main`, Docker construit le frontend et les images Java.
5. Docker Compose démarre les services définis, les workers, Prometheus et Grafana.
6. Jenkins attend les contrôles de santé Docker et confirme les vérifications HTTP. Le résumé est archivé en artefact `deployment-health.json`.

Les builds de branches de fonctionnalité continuent à vérifier le code sans déployer. Le déploiement automatique exige un job Jenkins qui observe `main`. Pour le job Pipeline actuel, ouvrir **Configurer → Pipeline**, choisir SCM Git, mettre le dépôt du projet comme URL, la branche `*/main` et `Jenkinsfile` comme chemin du script. Les identifiants Git restent ceux déjà enregistrés dans Jenkins.

## Démarrage local

Depuis la racine du dépôt, avec un fichier local `.env` contenant les chemins de modèles déjà utilisés par Compose :

```powershell
docker compose -f compose.yaml -f compose.monitoring.yaml -f compose.deploy.yaml --profile monitoring --profile varietes up -d --build
docker compose -f compose.yaml -f compose.monitoring.yaml -f compose.deploy.yaml --profile monitoring --profile varietes ps
```

Puis ouvrir le frontend à [http://localhost:5173](http://localhost:5173), Jenkins à [http://localhost:8080](http://localhost:8080), Prometheus à [http://localhost:9090/targets](http://localhost:9090/targets) et Grafana à [http://localhost:3000/d/olivesmart](http://localhost:3000/d/olivesmart). Les écrans de supervision s'ouvrent sur la même machine que Docker.

Les images Python déjà configurées dans le Compose local sont réutilisées. Jenkins reconstruit les services Spring et le frontend à chaque déploiement. Les poids YOLO, U-Net et variété restent sur disque et sont montés par les fichiers locaux de configuration Compose.
