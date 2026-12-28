# Performances locales OliveSmart

Sous Windows avec Java 21, installer JMeter 5.6.3 dans le profil utilisateur. Démarrer Keycloak (8180), le comptage (8081), la passerelle (8084), leurs workers et dépendances sur le poste de l’agent. Le test écrit six parcelles jm-* dans l’inventaire et une prédiction de test. Utiliser une instance de développement.

## Jenkins

Sur un agent Windows de confiance, placer les deux vues PNG dans OliveSmart-fixtures/one.png et two.png sous le profil utilisateur. Configurer le credential username/password olivesmart-keycloak-test-local pour l’administration du Keycloak de test local. Ne pas exposer ce credential aux branches non approuvées. Charger ce Jenkinsfile puis sélectionner RUN_JMETER. Les résultats sont archivés dans performance/results/build-<numéro>. Ouvrir html/index.html après extraction de toute l’archive.

## PowerShell

Définir JMETER_HOME, JM_ONE et JM_TWO (chemins absolus), KEYCLOAK_ADMIN et KEYCLOAK_ADMIN_PASSWORD dans l’environnement du processus puis exécuter ./performance/run.ps1 depuis la racine. Le script crée dix comptes temporaires agriculteur du groupe exploitation-a puis les supprime en fin de traitement. Si le processus est interrompu brutalement, contrôler les comptes jm-* dans Keycloak.

## Lecture des résultats

Les groupes sont successifs. PKCE mesure une connexion complète en trois requêtes HTTP, sans rendu du navigateur. Upload attend HTTP 202 et un UUID. Attente interroge le statut toutes les secondes jusqu'à COMPLETED et contrôle le nombre de détections. Prediction mesure un appel multipart avec deux photos et vérifie la réponse. Les mesures comprennent le coût du client Groovy, notamment la compilation initiale. Ne pas interpréter le débit global comme un nombre de requêtes HTTP par seconde. Le script exige 43 échantillons réussis. Aucun objectif de latence n’est imposé.
