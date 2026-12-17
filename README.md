# Cadence — Tableau de bord personnel offline-first (PWA)

Application web progressive (React 18 + TypeScript + Vite + Tailwind + Dexie + Workbox) pensée pour **iPhone (iOS Safari / écran d'accueil)** et **100 % utilisable hors connexion**, avec synchronisation vers Google Sheets via Google Apps Script.

---

## Déploiement en 5 étapes

### 1. Créer le Google Sheet et installer `backend/Code.gs`
1. Crée un nouveau Google Sheet (ex. `Cadence DB`).
2. Ouvre **Extensions → Apps Script**.
3. Remplace le contenu par celui de [`backend/Code.gs`](backend/Code.gs) et enregistre.
4. Dans le sélecteur de fonction en haut, choisis **`setupSheets`** puis clique sur **Exécuter** (accepte les autorisations Google). Les 5 onglets (`Tasks`, `Workouts`, `Goals`, `HealthCheckins`, `AgentActions`) sont créés automatiquement avec leurs colonnes.

### 2. Configurer le token et déployer l'API Apps Script
1. Dans Apps Script, va dans **Paramètres du projet → Propriétés du script** et ajoute :
   - Propriété : `API_TOKEN`
   - Valeur : un secret aléatoire (ex. généré par mot de passe).
2. Clique sur **Déployer → Nouveau déploiement → Application Web** :
   - **Exécuter en tant que** : *Moi*
   - **Qui a accès** : *Tout le monde*
3. Copie l'**URL de l'application Web** se terminant par `/exec`.

### 3. Tester en local (Mode Démo ou connecté)
```bash
npm install
npm run dev
```
- Sans `.env`, l'app démarre automatiquement en **Mode Démo locale** avec des données réalistes (tâches, séances de musculation, objectifs, 1 action agent V3).
- Pour connecter ton Google Sheet en local, copie `.env.example` vers `.env` et renseigne `VITE_API_URL` et `VITE_API_TOKEN`, ou saisis-les directement dans l'écran **Réglages** de l'app.

### 4. Déployer sur Vercel
1. Pousse le dossier sur un dépôt GitHub et importe-le dans **Vercel** (preset Vite, build `npm run build`, output `dist`).
2. Dans **Project Settings → Environment Variables**, ajoute :
   - `VITE_API_URL` = ton URL Apps Script `/exec`
   - `VITE_API_TOKEN` = le même `API_TOKEN` que dans Apps Script
3. Redéploie le projet.

### 5. Installer la PWA sur iPhone (iOS Safari)
1. Ouvre l'URL Vercel dans **Safari** sur iPhone.
2. Appuie sur le bouton **Partager** (carré avec flèche vers le haut) → **Sur l'écran d'accueil**.
3. Ouvre **Cadence** depuis l'icône sur l'écran d'accueil : grâce au Service Worker Workbox (`CacheFirst`), l'application s'ouvre instantanément même en **mode avion**. Les modifications hors ligne sont stockées dans IndexedDB (`syncQueue`) et poussées automatiquement dès le retour du réseau.
4. **Astuce iPhone 15 Pro (Bouton Action) :** dans l’app **Raccourcis**, crée un raccourci *Ouvrir l’URL* vers `https://ton-app.vercel.app/?action=new-task` (nouveau rappel) ou `/?action=start-workout` (démarrer une séance) et assigne-le au Bouton Action.

---

## Architecture V2 / V3 & Connexion Gemini
- **Parler à Gemini pour modifier l'app :** consulte [GEMINI_GUIDE.md](GEMINI_GUIDE.md) (Gem prêt à l'emploi + onglets `Guide_Gemini` et `Saisie_Sport_IA` + endpoints REST).
- **V2 (Bien-être, Apple Santé & Web Push) :** table IndexedDB `healthCheckins`, onglet `HealthCheckins`, et listeners `push` / `notificationclick` déjà câblés dans `src/sw.ts`.
- **V3 (Inbox Agent IA) :** table `agentActions`, onglet `AgentActions`, et panneau de validation **Approuver / Rejeter** accessible via la cloche dans le header.
