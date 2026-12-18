# Keycloak OliveSmart

`realm-olivesmart.json` est un realm importable au démarrage de Keycloak. Il
déclare le client public `olivesmart-frontend`, le flux Authorization Code
(standard) avec PKCE S256, les origines Vite en `localhost:5173` et
`127.0.0.1:5173`, les rôles `agriculteur` et `admin`, et les groupes de test
`exploitation-a` et `exploitation-b`.

Le mapper de groupes ajoute les chemins de groupe sans `/` à la claim JWT
`exploitation` dans les jetons d'accès et d'identité. Ainsi `agriculteur-a`
reçoit `exploitation: ["exploitation-a"]` et `agriculteur-b` reçoit
`exploitation: ["exploitation-b"]`. Le service variétés doit exiger un Bearer
JWT et autoriser l'accès aux données en comparant cette claim avec
l'exploitation demandée. Les rôles sont émis dans `realm_access.roles`.

## Comptes de démonstration

Les comptes sont importés sans mot de passe ni secret. Après import, définir
leurs mots de passe de développement de façon interactive avec `kcadm.sh`
(l'option `--password` invite à saisir le mot de passe) :

```sh
kcadm.sh config credentials --server http://localhost:8082 --realm master --user "$KEYCLOAK_ADMIN"
kcadm.sh set-password -r olivesmart --username agriculteur-a
kcadm.sh set-password -r olivesmart --username agriculteur-b
```

`KEYCLOAK_ADMIN` désigne le compte administrateur créé au démarrage. Choisir
des mots de passe locaux de développement ; ne pas les ajouter au dépôt.
L'authentification par mot de passe direct est désactivée sur le client public :
utiliser le flux navigateur Authorization Code avec PKCE.

## Proposition de service pour `compose.yaml`

Ajouter ce service sans modifier le fichier dans le cadre de cette tâche :

```yaml
  keycloak:
    image: quay.io/keycloak/keycloak:26.4
    command: ["start-dev", "--import-realm"]
    environment:
      KC_BOOTSTRAP_ADMIN_USERNAME: ${KEYCLOAK_ADMIN:-admin}
      KC_BOOTSTRAP_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD:?Définir KEYCLOAK_ADMIN_PASSWORD dans .env}
    ports:
      - "127.0.0.1:8082:8080"
    volumes:
      - ./auth/keycloak/realm-olivesmart.json:/opt/keycloak/data/import/realm-olivesmart.json:ro
```

Le port hôte proposé est `8082`. Copier `.env.example` vers le `.env` racine
(non suivi par Git) puis y définir `KEYCLOAK_ADMIN_PASSWORD` avant le
démarrage ; ne jamais mettre sa valeur dans un fichier suivi.
