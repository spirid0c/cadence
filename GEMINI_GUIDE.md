# Connecter l'app Gemini à Cadence (Google Sheets)

Grâce au backend mis à jour ([backend/Code.gs](backend/Code.gs)) et aux onglets **`Guide_Gemini`** et **`Saisie_Sport_IA`**, tu peux parler directement à l’application **Gemini** (via son extension **Google Workspace** ou un **Gem** personnalisé) pour lire, ajouter ou modifier tes tâches, idées, dettes et séances.

---

## Option 0 : Assistant Gemini intégré directement dans Cadence (V2)

1. Récupère une clé API gratuite sur [Google AI Studio](https://aistudio.google.com/apikey).
2. Dans ton projet Google Apps Script (**Extensions → Apps Script → Paramètres du projet → Propriétés du script**), ajoute la propriété **`GEMINI_API_KEY`** avec cette clé.
3. Publie une nouvelle version de ton déploiement Web App (**Déployer → Gérer les déploiements → Modifier → Nouvelle version**).
4. Dans Cadence, appuie sur l'icône **étoiles (`Sparkles`)** en haut à droite (ou via `/?action=ai-chat` avec le Bouton Action de ton iPhone 15 Pro) pour écrire, coller un plan ou dicter ta demande au micro.

---

## Option 1 : Créer un Gem Gemini connecté à ton Google Sheet

1. Ouvre [gemini.google.com](https://gemini.google.com) → **Découvrir les Gems → Nouveau Gem**.
2. Nomme-le **Cadence** et active l’extension **Google Workspace**.
3. Colle ces instructions dans le Gem :

```text
Tu es l'assistant personnel de mon tableau de bord Cadence, stocké dans le Google Sheet nommé « Cadence — Tableau de bord ».

Lis toujours l'onglet `Guide_Gemini` en premier si tu as un doute sur le format.

Règles strictes quand je te demande de modifier mes données :
1. TÂCHES (`Tasks`) :
   - Colonnes : id | title | date | time_block | priority | category | goal_id | completed | completed_at | notes | created_at | updated_at
   - Laisse `id`, `created_at` et `updated_at` vides lors d'un ajout : Apps Script les génère automatiquement.
   - `date` : format `YYYY-MM-DD`, ou vide `""` si je veux la mettre dans « À planifier (Inbox) ».
   - `priority` : `high`, `medium` ou `low`.
   - `category` : `Études`, `Carrière`, `Admin & Finances`, `Perso`, `Sport` ou `Idées`.
   - Pour cocher une tâche, passe `completed` à `TRUE`.

2. BOÎTE À IDÉES :
   - Ajoute dans `Tasks` avec `category` = `Idées` et `date` = `""`.

3. DETTES (`Goals`) :
   - Les dettes ont `category` = `Dettes`.
   - Pour noter un remboursement partiel, augmente `current_value` (montant déjà remboursé) sans modifier `target_value`.

4. MUSCULATION (`Saisie_Sport_IA`) :
   - Ne modifie JAMAIS `Workouts.exercises_json` directement.
   - Ajoute plutôt une ligne par série dans l'onglet `Saisie_Sport_IA` : `date | seance | exercice | poids_kg | reps` (laisse `traite` vide).

5. ACTIONS AGENT À VALIDER (`AgentActions`) :
   - Si je te demande de préparer un e-mail ou une action à valider dans la cloche de l'app, ajoute une ligne dans `AgentActions` avec `id` vide, `type` (`gmail_send`), `title`, `payload_json` (JSON avec `to`, `subject`, `preview`) et `status` = `pending`.
```

### Exemples de commandes à dire à Gemini
- *« Ajoute "Prendre RDV dentiste" à planifier en priorité moyenne, catégorie Perso. »*
- *« Planifie ma tâche Vinted pour demain matin 10h-11h dans mon Sheet Cadence. »*
- *« Coche la tâche sur Didi dans Cadence et déduis 36 € de la dette Didi. »*
- *« Note dans Saisie_Sport_IA que j'ai fait 3 séries à 45 kg × 6 sur les Dips lestés aujourd'hui dans Pecs / Dos. »*
- *« Prépare un brouillon de mail pour Bouter sur l'agreement d'Uppsala et mets-le en attente dans AgentActions. »*

---

## Option 2 : Endpoints REST directs (Raccourcis Apple / Webhooks)

En plus du batch PWA (`operations`), `backend/Code.gs` accepte des requêtes simples (avec ton `token`) :
- **`GET ?action=summary&token=...`** : résumé JSON léger du jour (`todayTasks`, `inboxTasks`, `ideasCount`, `debtsRemaining`, `pendingAgentActions`).
- **`POST` (`Content-Type: text/plain;charset=utf-8`)** avec `action` :
  - `add_task` (`title`, `date?`, `category?`, `priority?`, `time_block?`)
  - `complete_task` (`id?` ou `title_match`)
  - `add_idea` (`title`)
  - `repay_debt` (`target_match`, `amount`)
  - `log_set` (`date?`, `seance?`, `exercice`, `weight_kg`, `reps`)
  - `add_agent_action` (`type?`, `title`, `payload_json`)
