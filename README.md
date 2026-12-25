# OliveSmart
Comptage des oliviers, segmentation des couronnes et identification des varietes.

## Comptage en local

1. Placez les poids `modeles/best.pt` et `modeles/unet_resnet34.pt`, ou copiez `.env.example` vers `.env` et indiquez leurs emplacements. Pour ONNX, renseignez aussi `OLIVESMART_MODEL_FILENAME=best.onnx`.
2. À la racine, lancez `docker compose up --build -d`. Compose démarre séparément le worker YOLO et le worker U-Net, avec MinIO, RabbitMQ, PostGIS et les API Spring Boot.
3. Lancez l’interface selon le [README du frontend](frontend/README.md) et ouvrez l’adresse affichée par Vite pour envoyer une photo.

Spring Boot reçoit la photo sur le port local 8081, la dépose dans MinIO et place le job dans RabbitMQ. Il le récupère ensuite, appelle le worker Python en gRPC sur `olive-vision-worker:50051` et enregistre le résultat dans MinIO. React interroge le service pour afficher le nombre d’arbres et leurs rectangles. Le port 8080 reste disponible pour Jenkins.

Consultez [l’état du worker](http://127.0.0.1:8000/health) et, au besoin, `docker compose logs tree-detection-service olive-vision-worker`. Le fichier des poids est monté en lecture seule. MinIO et RabbitMQ utilisent des identifiants locaux pour le développement et restent sur le réseau Docker. Le [README du worker](comptage/README.md) décrit le contrat gRPC et les tests directs.

## Architecture applicative

React/TypeScript porte l’authentification globale Keycloak. L’interface appelle les API REST de comptage (`:8081`), d’inventaire (`:8082`) et de passerelle (`:8084`). Le service de comptage utilise YOLO puis importe les arbres détectés dans l’inventaire. L’inventaire appelle le worker **Segmentation** séparé par gRPC (`segmentation-worker:50052`) ; celui-ci lit l’image dans MinIO, produit le masque U-Net/ResNet34 et écrit le masque dans MinIO. L’inventaire conserve les arbres, parcelles et références de masques dans PostgreSQL/PostGIS. La passerelle valide les JWT Keycloak, appelle le worker de classification par gRPC (`varietes-worker:50053`) et enregistre les prédictions dans PostgreSQL/PostGIS.

## Démarrer l’application complète en local

1. Placez les fichiers entraînés dans `modeles/best.pt`, `modeles/unet_resnet34.pt` et `modeles/varietes/olivesmart_varietes_ensemble.joblib`. Les chemins sont configurables dans `.env`.
2. Copiez `.env.example` vers `.env` et définissez `KEYCLOAK_ADMIN_PASSWORD` pour administrer le serveur local. [Définissez le mot de passe d’un compte de démonstration](auth/keycloak/README.md) pour tester la connexion.
3. À la racine, lancez `docker compose --profile varietes up --build -d`. Sans les poids Variétés, lancez `docker compose up --build -d` pour démarrer les autres services.
4. Lancez le frontend sur une origine autorisée par Keycloak : `cd frontend && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. Ouvrez [OliveSmart](http://127.0.0.1:5173/).

Le profil `varietes` ajoute le worker de classification. La passerelle initialise les tables de prédiction dans PostGIS et valide les jetons Keycloak avant de transmettre les demandes au worker.

## Couronnes et carte

L’onglet **Couronnes et carte** montre le masque d’exemple et une parcelle fictive sur Leaflet. Le [socle couronnes et inventaire](segmentation/README.md) décrit PostGIS, le contrat gRPC et le fichier des poids U-Net à récupérer.

Pour charger une parcelle enregistrée, démarrer le [service d’inventaire](inventaire/README.md), puis saisir son identifiant dans l’onglet **Couronnes et carte**. Les arbres sans coordonnées apparaissent dans la liste. Le contrôle de ce formulaire et du GeoJSON est exécuté par l’étape **Tester la carte et la segmentation** du Jenkinsfile.

## Pipeline Jenkins

Le fichier [Jenkinsfile](Jenkinsfile) récupère le dépôt, installe les dépendances React à partir de `package-lock.json`, compile le frontend, lance les contrôles en parallèle, analyse les sources avec SonarQube et archive `frontend/dist/`.

1. Dans **Manage Jenkins → Plugins**, installer **NodeJS** et **SonarQube Scanner for Jenkins**. Dans **Manage Jenkins → Tools**, ajouter Node.js 24 sous le nom **Node 24** et SonarScanner sous le nom **SonarScanner**.
2. Créer un projet **Pipeline** et choisir **Pipeline script from SCM**, puis **Git**.
3. Dans **Manage Jenkins → System**, déclarer le serveur sous le nom **OliveSmart SonarQube** et stocker son jeton dans Jenkins Credentials. Configurer dans SonarQube le webhook `https://<jenkins>/sonarqube-webhook/` pour le Quality Gate.
4. Saisir `https://github.com/mfarrekimane-web/OliveSmart.git`, la branche à analyser (par exemple `*/feat/correction-authentification` après publication) et le chemin `Jenkinsfile`.
5. Cliquer sur **Build Now**. Dans **Console Output**, repérer les étapes de tests et d’analyse SonarQube. Les fichiers compilés apparaissent dans les artefacts d’un build réussi.

L’analyse est configurée dans `sonar-project.properties` avec la clé `olivesmart`. Le pipeline s’arrête si le Quality Gate échoue. Les noms **SonarScanner** et **OliveSmart SonarQube** doivent correspondre à ceux enregistrés dans Jenkins; aucun jeton SonarQube ne doit être ajouté au dépôt.

### Vérifier le comptage dans Jenkins

Les tests unitaires de comptage s’exécutent en trois étapes. React utilise Node 24, Spring Boot utilise un JDK 21 ou supérieur et l’outil Jenkins nommé exactement **Maven 3.9**, et le worker requiert Python 3 avec le module `venv` sur l’agent Jenkins. Le pipeline installe Pillow. Les tests unitaires fonctionnent sans MinIO, RabbitMQ ou les poids YOLO.

L’étape **Tester le comptage** lance les tests du formulaire. Pour tester aussi l’inférence, démarrez le worker avec ses poids, puis renseignez le paramètre de build `OLIVESMART_COUNTING_GRPC_ADDRESS`. Si Jenkins et le worker sont des conteneurs sur le même réseau Docker, utilisez `olive-vision-worker:50051`. Pour un agent Jenkins installé sur la machine hôte, utilisez `127.0.0.1:50051`.

### Vérifier l’inventaire dans Jenkins

Après publication de la branche à tester, sélectionnez cette branche dans le job. Dans la console du build, l’étape **Tester la carte et la segmentation** exécute `bash ci/test-carte-segmentation.sh`. Le même script se lance localement depuis la racine du dépôt avec Node.js 24 et les dépendances du frontend installées.

Le test gRPC envoie la photo d’exemple du dépôt et vérifie que le total correspond aux rectangles, que les rectangles restent dans la photo et que neuf tuiles ont été traitées. Depuis le dépôt, lancez `bash ci/test-comptage.sh` après l’installation des dépendances React. Définissez la même variable d’adresse pour inclure le vrai modèle. Les variables facultatives `OLIVESMART_COUNTING_GRPC_IMAGE` et `OLIVESMART_COUNTING_EXPECTED` permettent de tester une autre photo et un total attendu.

## Bilan des raccordements J4

La page **Couronnes et carte** présente le total d’arbres, les positions disponibles, les arbres sans coordonnées et l’état du masque. Ces indicateurs sont calculés à partir de l’inventaire chargé. Le dépôt ne contient pas de service `analytics-service`; la page le signale et n’invente pas de statistiques externes. Les services météo et satellite ne sont pas présents dans Compose, donc leurs données sont indiquées comme indisponibles.

Pour Variétés, une prédiction incertaine est enregistrée dans `verification_variete` et signalée à l’écran. Un compte portant le rôle Keycloak `admin` peut corriger la variété depuis le résultat; la correction enregistre la valeur, le réviseur et la date sans écraser la prédiction du modèle. Le contrôle d’accès Jenkins couvre 401 sans jeton, 403 pour une autre exploitation et le rôle requis pour la correction. L’inventaire n’associe pas encore les parcelles à une exploitation; limiter les réviseurs admin à leur exploitation demanderait ce raccordement. Le service de notifications est absent.

Dans Jenkins, l’étape **Tester la carte et la segmentation** se relance avec **Build Now**; sa sortie se lit dans **Console Output** sous le nom de l’étape. L’étape **Tester l’authentification et les varietes** contient les contrôles JWT. Pour exécuter ces vérifications localement, lancez `bash ci/test-carte-segmentation.sh` et `bash ci/test-varietes-auth.sh` depuis la racine.

## Démarrer avec les images de l’équipe

Copiez .env.example vers .env si nécessaire. Définissez OLIVESMART_REGISTRY avec le préfixe du registre privé partagé et OLIVESMART_TAG avec la version publiée. La valeur par défaut localhost:5000/olivesmart sert au marquage local. Définissez KEYCLOAK_ADMIN_PASSWORD puis [configurez le compte de démonstration](auth/keycloak/README.md).

Après publication, utilisez la même version des images YOLO, Segmentation et Variétés. Aucun fichier de modèle local n’est requis pour ce démarrage.

    docker login
    docker compose -f compose.yaml -f compose.registry.yaml pull olive-vision-worker segmentation-worker varietes-worker
    docker compose -f compose.yaml -f compose.registry.yaml up -d --build

Pour un registre autre que Docker Hub, indiquez son domaine à docker login. Lancez ensuite le [frontend React](frontend/README.md). Les workers YOLO et Segmentation démarrent par défaut ; le worker Variétés utilise le profil `varietes`.

## Construire les images sur la machine qui possède les modèles

Placez best.pt et unet_resnet34.pt dans modeles/ et olivesmart_varietes_ensemble.joblib dans modeles/varietes/. Définissez OLIVESMART_HF_CACHE dans .env avec le dossier contenant hub/ pour BioCLIP2, DINOv2 et DINOv3. Utilisez un cache local sans identifiants. Seuls les poids, configurations et références des trois modèles sont copiés dans l’image. Le worker Variétés fonctionne hors ligne.

    docker compose -f compose.yaml -f compose.registry.yaml -f compose.images.yaml build olive-vision-worker segmentation-worker varietes-worker
    docker compose -f compose.yaml -f compose.registry.yaml up -d --build

Pour publier après validation, configurez le registre privé et le tag avant la construction, connectez-vous puis utilisez la commande suivante.

    docker compose -f compose.yaml -f compose.registry.yaml push olive-vision-worker segmentation-worker varietes-worker
