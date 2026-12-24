# API Gateway

Le service `api-gateway` du Compose écoute sur le port local 8084. Il valide les jetons d’accès Keycloak, transmet les requêtes de détection et d’inventaire, et appelle le worker Python de classification via gRPC. Les prédictions sont enregistrées dans PostGIS.

Le Compose configure l’émetteur avec l’URL publique locale de Keycloak et utilise son adresse interne pour lire les clés de validation. Si vous utilisez un autre serveur Keycloak, adaptez ces deux adresses.

L’endpoint `/api/access-test/exploitations/{exploitationId}` compare l’exploitation demandée à celles déclarées dans le jeton. Les routes de prédiction et de distribution exigent une authentification.

Lorsque le fichier du classifieur est disponible, activez le profil `varietes` avec `docker compose --profile varietes up --build -d`.
