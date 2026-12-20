# API Gateway

Gateway Spring Cloud Gateway / Spring Security Resource Server, port hôte proposé : `8084` (port interne `8080`). Il valide les JWT auprès de l’issuer Keycloak configurable via `OLIVESMART_KEYCLOAK_ISSUER` (défaut `http://localhost:8180/realms/olivesmart`). Toutes les routes `/api/**` exigent un jeton valide. Le contrôle d’accès de démonstration exige que l’identifiant demandé figure dans le tableau `exploitation` du jeton, tel qu’émis par le mapper de groupes Keycloak.

Les routes détection et inventaire sont transmises aux ports hôte 8081 et 8082. Les routes `/api/varieties/**` et `/api/orchards/**` sont préparées vers un service variétés configurable (défaut `localhost:8083`). Dans un déploiement Compose, les variables `OLIVESMART_DETECTION_URI`, `OLIVESMART_INVENTORY_URI` et `OLIVESMART_VARIETIES_URI` doivent pointer vers les noms DNS des services et leurs ports internes.

## Proposition pour `compose.yaml`

Ajouter un service `api-gateway` avec `build: { context: ., dockerfile: api-gateway/Dockerfile }`, dépendances sur `tree-detection-service` et `orchard-inventory-service`, et les variables :

```yaml
environment:
  OLIVESMART_KEYCLOAK_ISSUER: ${OLIVESMART_KEYCLOAK_ISSUER:-http://localhost:8180/realms/olivesmart}
  OLIVESMART_DETECTION_URI: http://tree-detection-service:8080
  OLIVESMART_INVENTORY_URI: http://orchard-inventory-service:8080
  OLIVESMART_VARIETIES_URI: ${OLIVESMART_VARIETIES_URI:-http://varieties-service:8080}
ports:
  - "127.0.0.1:${OLIVESMART_GATEWAY_PORT:-8084}:8080"
```

Le serveur Keycloak doit être joignable à l’issuer configuré depuis le conteneur. Aucun changement n’a été fait à `compose.yaml`.
