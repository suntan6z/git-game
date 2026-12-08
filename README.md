# 🎮 Apprends Git

> **▶️ Jouer en ligne : [git-game.statichost.page](https://git-game.statichost.page)**

Un petit **jeu dans le navigateur** pour apprendre à collaborer avec **Git & GitHub**,
sans rien installer et sans aucun risque. Pensé pour être jouable par **n'importe qui** :
tu entres simplement ton nom au début, et le jeu se personnalise autour de toi.

Tu rejoins une équipe qui développe un **site web**, et tu apprends, niveau par niveau, à :
naviguer dans le terminal → te configurer → **cloner** le dépôt → créer ta **branche** →
écrire ta page → `add` / `commit` → `pull` (rester synchro) → `push` →
ouvrir une **Pull Request** → la faire **fusionner** → et même **résoudre un conflit de fusion**.

Le jeu est **en français**, donne des **points et des étoiles ⭐**, et surtout : quand tu te
trompes, il **explique pourquoi** et te laisse réessayer autant de fois que tu veux.

---

## ▶️ Comment jouer

### Le plus simple
**Double-clique sur `index.html`** : le jeu s'ouvre dans ton navigateur. C'est tout.
(Une connexion internet est utile au premier lancement pour charger Bootstrap.)

### Avec un petit serveur local (optionnel)
Depuis le dossier du jeu :

```bash
python3 -m http.server 8000
```

Puis ouvre **http://localhost:8000** dans ton navigateur.

---

## 🌐 Mettre le jeu en ligne

Le site est **100 % statique** (HTML/CSS/JS, aucun build) : il se déploie sur n'importe quel
hébergeur statique.

- **En production**, il est hébergé sur [statichost.eu](https://statichost.eu) et accessible à
  **[git-game.statichost.page](https://git-game.statichost.page)** : on connecte le dépôt GitHub,
  et chaque `push` sur `main` met le jeu à jour automatiquement.
- **Alternative GitHub Pages** : *Settings → Pages → Deploy from a branch*, branche `main`,
  dossier `/ (root)`. Le fichier `.nojekyll` est déjà présent pour servir les fichiers tels quels.

Le référencement est prêt : `robots.txt`, `sitemap.xml`, balises **Open Graph**/Twitter,
favicon, page **404** personnalisée et URL canonique.

---

## 🗂️ Structure du projet

```
git-game/
├── index.html        # la page du jeu (HUD, terminal, panneaux, modales) + balises SEO
├── 404.html          # page d'erreur personnalisée
├── css/style.css     # thème neutre + style du terminal
├── js/engine.js      # système de fichiers virtuel + moteur Git simulé + commandes
├── js/levels.js      # les niveaux (textes FR, validations, indices)
├── js/game.js        # interface, score, étoiles, sauvegarde locale, enchaînement
├── favicon.svg       # icône (onglet + résultats de recherche)
├── og-image.svg      # image d'aperçu au partage (Open Graph / Twitter)
├── robots.txt        # autorise l'indexation + pointe vers le sitemap
├── sitemap.xml       # plan du site pour les moteurs de recherche
├── .nojekyll
├── .gitignore
└── README.md
```

Aucune dépendance à installer : Bootstrap 5 est chargé via CDN.
La progression est sauvegardée automatiquement dans le navigateur (`localStorage`) :
on peut fermer et reprendre plus tard.

---

## 🎓 Notes pédagogiques

- Le terminal est **simulé** : les commandes (`git clone`, `git add`, `git commit`, `git push`…)
  produisent des sorties réalistes, mais rien n'est exécuté sur la vraie machine.
- Le scénario est **générique** : tu travailles sur un site web d'équipe fictif, avec un
  coéquipier (Alex) et une mainteneuse qui relit tes Pull Requests (Sam). Tout ce que tu
  apprends se transpose tel quel sur **n'importe quel vrai projet Git**.
- À la fin, un **aide-mémoire Git** récapitule toutes les vraies commandes
  (imprimable / exportable en PDF), à garder sous la main pour travailler *pour de vrai*.

> Simplification assumée : pour rester simple, le jeu ne simule pas l'isolation des fichiers
> entre branches. L'objectif est de maîtriser le **flux de collaboration** et les commandes.

Bon apprentissage ! 🚀

---

## Dépôts

Le dépôt principal est sur [Forgejo](https://git.legaragenumerique.fr/enzo/git-game). [GitHub](https://github.com/suntan6z/git-game) n'est qu'un miroir mis à jour automatiquement : ne rien modifier directement dessus.
---

## 📄 Licence

Projet publié sous licence [MIT](LICENSE) — libre à toi de le réutiliser, l'adapter ou t'en
inspirer pour ton propre atelier ou ta propre équipe.
