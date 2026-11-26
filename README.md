# Harmony — agenda pour iPhone et Android

Harmony est un agenda professionnel en français, pensé pour la RDC, qui s'installe sur iPhone, iPad, téléphones et tablettes Android. Il reprend tout l'agenda web et règle ses trois limites :

| Limite de la version web | Solution dans l'application |
| --- | --- |
| Rappels seulement agenda ouvert | **Notifications programmées dans le téléphone** (`expo-notifications`) : elles arrivent application fermée, écran verrouillé et sans connexion, à l'heure exacte (autorisation `USE_EXACT_ALARM`, prévue pour les agendas), et sont reprogrammées après un redémarrage. Une **tâche de fond** (`expo-background-task`) recalcule les rappels toutes les 6 h environ, même si l'application n'est jamais ouverte. Onglet Plus : état des autorisations, bouton « Tester un rappel », accès aux réglages de batterie. |
| Pas de synchronisation Google ou Outlook | **Calendrier du téléphone** (`expo-calendar`) : le téléphone est déjà relié aux comptes Google, Outlook (Exchange) et iCloud. L'application affiche leurs rendez-vous et peut y recopier les siens : ils apparaissent alors sur tous les appareils du compte. Aucun mot de passe ni serveur n'est nécessaire. |
| Ne s'installe pas | **Application native** iPhone et Android (Expo SDK 58, React Native), compilée et publiée avec EAS. |

## Fonctions

Harmony réunit dans une seule application ce que font séparément :

- **Structured** — onglet **Journée** : fil de la journée où rendez-vous et tâches à heure fixe se suivent, avec leur durée, les temps libres entre eux, une barre de progression et des cases à cocher. Les tâches du jour sans heure sont « à caser » : un appui les place dans le premier moment libre.
- **Todoist (to-do list)** — onglet **Tâches** : vues Aujourd’hui (avec les retards), À venir, Listes et Tableau ; priorités 1 à 4, échéance, heure et durée, tâches répétées (chaque jour, jours ouvrables, chaque semaine, chaque mois), sous-tâches, notes. Saisie rapide : « Rappeler le DG demain 10h !1 #Cabinet pendant 30 min ».
- **Notion** — pages à blocs (titres, cases à cocher, puces, listes numérotées, citations, séparateurs, **gras**), liens entre pages `[[Titre]]` avec « Mentionnée dans », sous-pages, modèles (compte rendu de réunion, note d’alerte, journal du jour, projet, liste) et tableau de tâches À faire, En cours, Fait.
- **Apple Notes** — dossiers, notes épinglées, listes à cocher, recherche dans toutes les pages, modes Lecture et Écriture.
- **Google Agenda** — invités, lien de visioconférence (Meet, Zoom, Teams) avec « Rejoindre la visio », invitation par e-mail, bouton « Ajouter à Google Agenda », en plus de la synchronisation par le calendrier du téléphone.

- **Paiements** — factures, loyer, électricité, eau, internet, frais scolaires, abonnements, crédits : montant en USD, FC, EUR ou FCFA, échéance unique ou répétée (semaine, mois, trimestre, année), moyen de paiement (M-Pesa, Airtel Money, Orange Money, banque…), bénéficiaire et référence, rappel à 9 h quelques jours avant puis le jour même, bouton « Payé » qui passe à l’échéance suivante, historique et total du mois par devise. Les échéances apparaissent dans l’Agenda, en tête de la Journée et dans le briefing. Harmony n’effectue aucun paiement.
- **Contacts et WhatsApp** — participants choisis dans les contacts du téléphone, bénéficiaire d’un paiement, personne liée à une tâche ; anniversaires des contacts dans l’agenda avec rappel à 9 h. WhatsApp s’ouvre avec le message prêt (invitation, rappel de rendez-vous, paiement effectué, briefing, vœux) : l’utilisateur appuie sur « Envoyer », WhatsApp n’autorisant ni l’envoi automatique ni la lecture des conversations. Un message copié dans WhatsApp se colle dans la saisie rapide pour devenir un rendez-vous ou une tâche.
- **Animations** — cases à cocher qui rebondissent avec une légère vibration, listes qui s’animent quand un élément arrive, change de place ou disparaît, fil de la journée en cascade, barre de progression qui se remplit, point « maintenant » qui pulse, sélecteur de vue qui glisse, onglets en fondu, messages qui glissent. Tout se coupe si le téléphone demande de réduire les animations.

Et aussi :

- Vues Jour (heure par heure, appui sur une case vide pour créer), Semaine (avec bilan des heures par catégorie), Mois et Liste.
- Saisie rapide en langage naturel : « Réunion avec le DG jeudi 10 h à la Gombe », « lobi 9h culte », « kesho 8h30 mkutano ». La dictée passe par le micro du clavier du téléphone.
- Catégories en nuances de gris, blocs protégés, rendez-vous « à valider », répétitions chaque semaine ou chaque mois, avec modification ou suppression d'une seule occurrence.
- Fuseaux de Kinshasa (UTC+1) et de Lubumbashi (UTC+2), heure de départ conseillée, jours fériés de la RDC (ordonnance n° 23/042 du 30 mars 2023).
- Notes (épinglées, liées à un rendez-vous, comptes rendus), tâches, planification automatique des tâches dans les créneaux libres.
- Recherche de créneau libre, briefing du jour lu à voix haute (synthèse vocale du téléphone, sans connexion), partage par WhatsApp, export iCalendar.
- Verrouillage par empreinte, visage ou code du téléphone ; éléments confidentiels masqués et jamais recopiés dans Google ou Outlook.
- Assistant (questions, déplacements, comptes rendus) via le petit serveur `server-ia/`, facultatif.
- Tout fonctionne hors connexion : les données restent sur le téléphone.

## Contenu

| Dossier | Rôle |
| --- | --- |
| `mobile/` | L'application (TypeScript, Expo Router). Écrans dans `src/app/`, logique dans `src/lib/`. |
| `mobile/tests/` | 22 tests de la logique : analyse des phrases et des tâches, répétitions, fuseaux, départs, jours fériés, créneaux, confidentialité, pages à blocs, fil de la journée, paiements, numéros WhatsApp, anniversaires. |
| `server-ia/` | Serveur de l'assistant, sans dépendance (Node 22) ; garde la clé de l'API Claude. |

## Essayer

```bash
cd mobile
npm install
npm test           # logique
npx tsc --noEmit   # typage
npx expo start     # puis scanner le code avec l'application Expo Go
```

Les notifications et le calendrier du téléphone demandent une version de développement (`npx expo run:android` ou `npx expo run:ios`) ou une compilation EAS : voir **MISE-EN-LIGNE.md**.

## Vérifications faites

- Typage TypeScript strict : sans erreur.
- Compilation JavaScript complète pour Android et iOS (`npx expo export`) : réussie.
- Tests de la logique : 22 sur 22.
- Serveur de l'assistant : contrôle de la clé, des entrées et de la santé.

Non vérifié ici, faute de téléphone : l'affichage réel sur appareil, la réception des notifications et la lecture des calendriers Google et Outlook. À tester sur un téléphone avec la version « preview » (voir MISE-EN-LIGNE.md).
