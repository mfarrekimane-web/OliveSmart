# Supervision locale OliveSmart

Depuis la racine du projet, renseigner une valeur privée pour `GRAFANA_ADMIN_PASSWORD` dans le fichier local `.env` avant la première création du volume Grafana. Conserver la configuration habituelle des modèles et des workers. Pour une pile déjà démarrée, exécuter dans PowerShell avec les mêmes fichiers de surcharge que pour le démarrage habituel si nécessaire.

```powershell
docker compose -f compose.yaml -f compose.monitoring.yaml --profile monitoring up -d --build --no-deps tree-detection-service orchard-inventory-service api-gateway keycloak prometheus grafana
```

Les ports 9090 et 3000 sont limités à la boucle locale. Grafana permet la consultation anonyme en lecture seule pour la démonstration locale. Ne pas publier ces ports sur Internet. Les ports de collecte 9091 (Spring) et 9000 (Keycloak) restent internes au réseau Docker.

## Démonstration

1. Ouvrir [les cibles Prometheus](http://localhost:9090/targets) et vérifier les cinq cibles UP, dont Prometheus lui-même.
2. Ouvrir [OliveSmart dans Grafana](http://localhost:3000/d/olivesmart) et choisir une période couvrant le lancement.
3. Dans [Jenkins](http://localhost:8080/job/OliveSmart-JMeter/), lancer le scénario JMeter sur les données de test. Conserver le numéro du build et son rapport JTL.
4. Capturer les courbes après au moins deux collectes (intervalle de 15 s). Comparer la période avant et pendant la charge.

La disponibilité indique que les métriques sont accessibles. Les durées gRPC incluent le transport et le temps d’attente de chaque appel terminé, y compris les échecs. Elles ne mesurent pas uniquement le calcul des modèles. La mémoire JVM et le CPU concernent les processus Java. Les appels HTTP sont comptés par service, un même parcours peut donc apparaître plusieurs fois. Utiliser JMeter pour la latence observée par le client. Une série absente ne prouve pas que le nombre d’erreurs est nul.
