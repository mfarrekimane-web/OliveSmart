# Interface de comptage OliveSmart

Frontend React/TypeScript. L’exemple intégré montre le résultat réel du test YOLOv8m sur la photo 39 du jeu [OliveTreeCrownsDb](https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection), par Hnida et al., sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La photo est redimensionnée pour l’affichage et les rectangles sont superposés par l’interface.

## Lancer et compiler

Depuis la racine du dépôt, dans PowerShell :

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
npm.cmd --prefix frontend run build
```

Le proxy Vite envoie le comptage vers le port 8081, l’inventaire vers le port 8082 et les demandes de variétés vers la passerelle sur le port 8084. Pour changer une adresse, copiez `.env.example` en `.env.local` dans `frontend`. En déploiement, servez `dist/` et exposez `/api` sur la même origine.

## Contrat de comptage

- `POST /api/detections/jobs` reçoit un formulaire multipart avec `image` (JPEG ou PNG) et `parcelId`. La réponse JSON contient `{"id":"job-123"}`.
- `GET /api/detections/jobs/{id}` renvoie `{"status":"PENDING"}`, `{"status":"RUNNING"}`, `{"status":"FAILED","error":"…"}`, ou `{"status":"COMPLETED","result":{…}}`.
- `result` contient `count`, `imageWidth`, `imageHeight`, `tileCount` et `detections`. Chaque détection fournit `xMin`, `yMin`, `xMax`, `yMax` en pixels et `confidence`.
- Le composant `CountingPage` accepte une fonction `getAccessToken` pour que le site transmette le JWT fourni par la configuration Keycloak du groupe.

Le comptage peut être testé en local avec le Docker Compose du dépôt. Keycloak sera raccordé avec la passerelle du groupe. Le bouton « Voir un exemple réel » fonctionne localement dès maintenant.
