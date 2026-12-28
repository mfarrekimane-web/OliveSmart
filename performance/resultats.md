# Tests de performance d’OliveSmart

Le 28 décembre 2026, une campagne locale Apache JMeter 5.6.3 exécutée en ligne de commande sous Windows avec Java 21 a produit 43 mesures applicatives sans erreur en 5 min 07 s. Les services Docker et le générateur de charge partageaient le même ordinateur. Les trois scénarios ont été exécutés successivement, sans préchauffage dédié.

| Opération | Utilisateurs virtuels × répétitions | Moyenne (s) | Minimum (s) | Maximum (s) |
|---|---:|---:|---:|---:|
| Connexion Keycloak avec PKCE | 10 × 3 | 0,490 | 0,134 | 3,770 |
| Envoi de la photo aérienne et réception du numéro de tâche | 3 × 2 | 1,111 | 0,173 | 2,851 |
| Attente du résultat du comptage après acceptation | 3 × 2 | 42,995 | 21,537 | 70,604 |
| Envoi de deux photos et prédiction variétale | 1 × 1 | 198,037 | — | — |

Les dix utilisateurs Keycloak ont été introduits progressivement sur dix secondes. Le scénario mesure le flux HTTP complet jusqu’au jeton, sans rendu du navigateur. Les six comptages portent sur la même photo aérienne et des parcelles de test distinctes. La réception du code HTTP 202 signifie que le service accepte le traitement. En ajoutant l’attente jusqu’au statut COMPLETED, le délai moyen atteint 44,106 s. Il comprend le passage en file, le traitement et le délai de consultation du statut.

La classification sur CPU utilise uniquement DINOv3-L à six tuiles. Le service a proposé Menara avec un score de 52,45 %. La réponse valide le fonctionnement technique de la requête. Les deux images PNG de test générées ne permettent pas de valider la variété réelle. Une seule observation ne permet pas d’estimer les performances habituelles du modèle ni celles de l’ensemble complet.

Ces 43 échantillons regroupent plusieurs requêtes HTTP. Le taux d’erreur observé ne garantit pas la stabilité à une charge plus élevée. La campagne a été exécutée localement hors Jenkins.
