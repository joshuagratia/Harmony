# Mise en ligne d'Harmony

Ce guide s'adresse au développeur ou à l'agence qui publiera l'application. Aucun Mac ni Android Studio n'est nécessaire : tout se fait avec EAS, le service de compilation d'Expo.

## 1. Préparer

1. Comptes à ouvrir : [expo.dev](https://expo.dev) (gratuit), **Apple Developer Program** (99 USD par an) pour l'App Store, **Google Play Console** (25 USD une fois) pour le Play Store.
2. Dans `mobile/app.json`, remplacer :
   - le nom `"name": "Harmony"` est déjà en place ;
   - `com.exemple.harmony` (iOS et Android) par votre identifiant, par exemple `cd.monorganisation.harmony` ;
   - les images de `mobile/assets/` (icône 1024 × 1024, écran de démarrage) par les vôtres, en noir et blanc.
3. Installer et se connecter :

```bash
cd mobile
npm install
npx eas-cli@latest login
npx eas-cli@latest init
```

## 2. Tester sur un téléphone avant de publier

```bash
npx eas-cli@latest build --profile preview --platform android
```

EAS fournit un lien vers un fichier `.apk` à installer directement sur un téléphone Android. Pour l'iPhone, `--platform ios` avec le profil `preview` installe l'application sur les iPhone enregistrés (`npx eas-cli@latest device:create`).

À vérifier sur le téléphone :

- **Notifications** : créer un rendez-vous dans 20 minutes avec un rappel de 15 minutes, fermer l'application, verrouiller l'écran.
- **Google et Outlook** : ajouter le compte dans les réglages du téléphone, puis dans l'application, onglet **Plus** › « Google, Outlook et calendrier du téléphone » : autoriser, cocher les calendriers à afficher, et choisir celui où recopier vos rendez-vous.
- **Verrouillage** : Plus › Sécurité.

## 3. Publier

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Pour les fiches des stores, préparer : description en français, captures d'écran (iPhone 6,7 pouces, Android), politique de confidentialité en ligne. Points à déclarer :

- **Données** : l'application ne collecte rien ; tout reste sur le téléphone. Si l'assistant est activé, les questions et l'agenda des 30 jours concernés transitent par votre serveur vers l'API Claude, sans être enregistrés.
- **Autorisations** : calendrier (afficher Google et Outlook, y recopier les rendez-vous), notifications (rappels), alarmes exactes (`USE_EXACT_ALARM` : Google Play l'accepte pour les applications d'agenda ; à justifier dans la déclaration « Alarmes exactes » de la Play Console), Face ID (verrouillage). Les textes d'explication sont déjà dans `app.json`.
- **Contacts** : lecture seule (`READ_CONTACTS`), pour les participants, les bénéficiaires et les anniversaires ; rien ne quitte le téléphone. À déclarer dans la section « Sécurité des données » de la Play Console et dans la fiche App Store.
- **Paiements** : l'application enregistre des montants et des échéances saisis par l'utilisateur, sans jamais effectuer de paiement ni se connecter à un service financier.

Les mises à jour qui ne touchent que le code JavaScript peuvent être envoyées sans repasser par les stores : `npx eas-cli@latest update --branch production`.

## Installer directement sur un téléphone avec Android Studio (Windows)

Le dossier `mobile/android` est un projet Android Studio prêt à ouvrir.

1. Installer Node.js (version LTS, nodejs.org).
2. Dans `mobile`, double-cliquer sur **PREPARER-WINDOWS.bat** (télécharge les composants, une seule fois).
3. Android Studio › File › Open › choisir le dossier `mobile\android` › Trust Project. Attendre la fin de « Gradle sync ».
4. Téléphone : Options pour les développeurs › Débogage USB activé, téléphone branché, autorisation acceptée. Il apparaît en haut d'Android Studio à la place de « No Devices ».
5. Build › Select Build Variant… › `app` : **release**. Puis le bouton ▶ (Run ‘app’). Harmony s'installe et fonctionne ensuite sans l'ordinateur.

L'application ainsi installée est signée avec la clé de test : parfaite pour vos téléphones, mais le Play Store exige la compilation « production » décrite plus haut.

## 4. Assistant (facultatif)

Sans serveur, l'application fonctionne entièrement ; la saisie rapide utilise alors l'analyse locale des phrases.

1. Créer une clé sur [console.anthropic.com](https://console.anthropic.com).
2. Inventer une clé d'application longue et aléatoire (par exemple `openssl rand -hex 24`).
3. Lancer le serveur derrière HTTPS (Caddy ou Nginx avec Let's Encrypt) :

```bash
cd server-ia
docker build -t harmony-ia .
docker run -d --restart unless-stopped -p 8787:8787 \
  -e ANTHROPIC_API_KEY=sk-ant-... -e APP_KEY=votre-cle-d-application harmony-ia
```

4. Dans l'application : Plus › Assistant, saisir l'adresse HTTPS du serveur et la clé d'application.

Réglages du serveur : `ANTHROPIC_MODEL` (analyse et comptes rendus, par défaut `claude-haiku-5-5`), `ANTHROPIC_MODEL_ASSISTANT` (questions, par défaut `claude-sonnet-5-5`), `REQUESTS_PER_MINUTE` (20 par défaut et par adresse). Vérification : `https://votre-serveur/sante`.

## Limites connues

- **iOS** garde au plus 64 notifications en attente : l'application programme les 60 plus proches et les recalcule à chaque ouverture et à chaque modification.
- **Recopie vers Google ou Outlook** : une occurrence déplacée d'un rendez-vous répété est retirée de la série et recopiée comme rendez-vous séparé. Ce retrait dépend du calendrier du téléphone : à vérifier sur appareil.
- **Rendez-vous Google et Outlook** : affichés en lecture ; un appui les ouvre dans le calendrier du téléphone pour les modifier.
- **Partage d'agenda d'équipe** en direct entre plusieurs téléphones : passe aujourd'hui par un calendrier Google ou Outlook partagé (recopie + affichage). Une synchronisation propre à l'application demanderait un serveur de données, à prévoir dans une version suivante.
