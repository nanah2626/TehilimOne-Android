# TEHILIM ONE — Android + Cloudflare
Prototype 0.1.0, application Android WebView + Cloudflare Worker avec Durable Objects SQLite. Aucune clé ni mot de passe n'est inclus.

## GitHub
Le workflow GitHub Actions compile un APK de test signé debug, vérifie sa signature et publie l'artefact TEHILIM-ONE-APK. Un APK debug n'a pas une signature de production stable entre runners; configurer une clé de publication conservée en sécurité avant distribution et OTA.

## Cloudflare
Configurer les secrets GitHub CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_API_TOKEN (jeton Cloudflare limité au compte et aux permissions nécessaires à Workers, Durable Objects et déploiement workers.dev). Les anciens secrets de MaTV ne se transfèrent pas. Le workflow déploie le Worker tehilim-one, vérifie /api/health puis intègre l'origine HTTPS à l'APK. Si l'URL n'est pas détectée, définir la variable GitHub Actions TEHILIM_URL sur l'origine HTTPS exacte affichée dans Cloudflare. Vérifier les éventuels coûts/quotas Cloudflare avant activation.

## Limites
L'APK en mode local n'est pas une application communautaire connectée. Une fois le Worker publié, les groupes partagés sont protégés par identifiant aléatoire (toute personne détenant le lien peut y accéder). Réservations transactionnelles, expiration de 30 minutes, 150 chapitres. Ne saisir aucun nom complet ni information médicale sans consentement. Avant lancement public: authentification/gestion des invitations, effacement et rétention des données, limitation de débit, tests en environnement Cloudflare réel, politique de confidentialité. Notifications push/SMS, signature de production, textes intégraux sous licence des sidourim et base mondiale des hiloulot restent à intégrer. Le calendrier et les textes disponibles nécessitent Internet. Le bulletin vocal dépend du navigateur/WebView.
