# Interface de comptage OliveSmart

Frontend React/TypeScript. L’exemple intégré montre le résultat réel du test YOLOv8m sur la photo 39 du jeu [OliveTreeCrownsDb](https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection), par Hnida et al., sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La photo est redimensionnée pour l’affichage et les rectangles sont superposés par l’interface.

## Lancer et compiler

Depuis la racine du dépôt, dans PowerShell :

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
npm.cmd --prefix frontend run build
```

Pour un backend sur une autre adresse, copiez `.env.example` en `.env.local` dans le dossier `frontend`, puis renseignez `OLIVESMART_GATEWAY_URL`. Le proxy de développement envoie `/api` vers la passerelle. En déploiement, servez `dist/` et exposez `/api` sur la même origine.

## Contrat à raccorder côté passerelle Spring

- `POST /api/detections/jobs` reçoit un formulaire multipart avec `image` (JPEG ou PNG) et `parcelId`. La réponse JSON contient `{"id":"job-123"}`.
- `GET /api/detections/jobs/{id}` renvoie `{"status":"PENDING"}`, `{"status":"RUNNING"}`, `{"status":"FAILED","error":"…"}`, ou `{"status":"COMPLETED","result":{…}}`.
- `result` contient `count`, `imageWidth`, `imageHeight`, `tileCount` et `detections`. Chaque détection fournit `xMin`, `yMin`, `xMax`, `yMax` en pixels et `confidence`.
- Le composant `CountingPage` accepte une fonction `getAccessToken` pour que le site transmette le JWT fourni par la configuration Keycloak du groupe. Contactez le service via la passerelle HTTP.

La route REST de création du job et la configuration Keycloak seront raccordées lorsque les services du groupe seront disponibles. Le bouton « Voir un exemple réel » fonctionne localement dès maintenant.
