/* ===================================================================
   engine.js — Le moteur du jeu
   - Système de fichiers virtuel
   - Moteur Git simulé (+ "GitHub" / origin)
   - Analyse et exécution des commandes
   - Détection des erreurs courantes (feedback pédagogique)

   Tout est exposé sous window.Jeu. Rien ne touche au vrai système :
   on peut tout essayer sans aucun risque.
   =================================================================== */
(function () {
  "use strict";

  const Jeu = {};
  window.Jeu = Jeu;

  /* ----------------------------------------------------------------
     Le coéquipier et la mainteneuse du projet (personnages non-joueurs)
     - Alex : coéquipier qui pousse sa page pendant le niveau "git pull"
     - Sam  : mainteneuse qui relit et fusionne les Pull Requests
     ---------------------------------------------------------------- */
  const COEQUIPIER = "Alex";
  const MAINTENEUSE = "Sam";
  Jeu.MAINTENEUSE = MAINTENEUSE;

  // enlève les accents et rend un identifiant utilisable dans un nom de branche
  function slugify(s) {
    return String(s || "")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "dev";
  }

  // construit le profil du joueur à partir du nom qu'il a saisi
  Jeu.makePerso = function (nomSaisi) {
    const nom = (String(nomSaisi || "").trim()) || "Dev";
    const prenom = nom.split(/\s+/)[0];
    const slug = slugify(prenom);
    return {
      nom,
      prenom,
      email: slug + "@example.com",   // suggestion pour « git config » (le jeu accepte tout)
      page: "contact.html",
      titrePage: "Contact",
      branche: slug + "/page-contact",
      autreNom: COEQUIPIER,
      autrePage: "apropos.html",
    };
  };

  /* ----------------------------------------------------------------
     Contenu initial du dépôt (ce que `git clone` télécharge)
     Le projet vient de démarrer : Sam a posé la structure et la page
     d'accueil. Ta page (et celle de ton coéquipier) n'existe pas
     encore — c'est tout l'enjeu du jeu.
     ---------------------------------------------------------------- */
  const README = `# Site web d'équipe 🌐

Site vitrine réalisé en équipe, en HTML/CSS avec **Bootstrap 5**.
Un petit projet pour apprendre à collaborer avec Git & GitHub.

## Équipe & répartition des pages
- index.html   → Sam    (page d'accueil) ✅ fait
- apropos.html → Alex   (page « à propos »)
- liens.html   → tous   (page de liens utiles)
- contact.html → à toi ! (page de contact)

## Règle d'or de collaboration
Chacun travaille sur SA page, dans SA branche, puis ouvre une Pull Request.
On ne pousse jamais directement sur main sans relecture !
`;

  const SNIPPET_INDEX = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Accueil — Site web d'équipe</title>
  <link rel="stylesheet" href="css/bootstrap.min.css">
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <nav class="navbar navbar-expand-lg">...</nav>
  <section class="hero-page">Bienvenue sur notre site…</section>
  <footer>© Site web d'équipe</footer>
</body>
</html>`;

  function freshRepoTree() {
    return {
      t: "d",
      c: {
        "README.md": { t: "f", content: README },
        "index.html": { t: "f", content: SNIPPET_INDEX },
        "liens.html": { t: "f", content: "<!doctype html><!-- page de liens, commune à l'équipe -->" },
        "css": {
          t: "d",
          c: {
            "style.css": { t: "f", content: "/* couleurs du site : #2563eb, #0f172a */" },
            "bootstrap.min.css": { t: "f", content: "/* Bootstrap 5 (minifié) */" },
          },
        },
        "js": {
          t: "d",
          c: { "bootstrap.bundle.min.js": { t: "f", content: "// Bootstrap 5 JS" } },
        },
        "assets": { t: "d", c: { "logo.svg": { t: "f", content: "<svg><!-- logo --></svg>" } } },
        "images": { t: "d", c: {} },
      },
    };
  }

  const REPO_TRACKED = [
    "README.md", "index.html", "liens.html",
    "css/style.css", "css/bootstrap.min.css",
    "js/bootstrap.bundle.min.js", "assets/logo.svg",
  ];

  const REPO_COMMITS = [
    { hash: "c3a9f12", msg: "Ajout structure Bootstrap + style.css", author: MAINTENEUSE },
    { hash: "a17b8e0", msg: "Page d'accueil (index.html)", author: MAINTENEUSE },
    { hash: "f02d4c1", msg: "Initialisation du projet", author: MAINTENEUSE },
  ];

  /* ----------------------------------------------------------------
     Création d'un état de partie tout neuf
     ---------------------------------------------------------------- */
  Jeu.createState = function (nomJoueur) {
    const perso = Jeu.makePerso(nomJoueur);
    return {
      version: 1,
      perso,
      // système de fichiers : la "machine" du joueur
      fs: {
        t: "d",
        c: {
          home: {
            t: "d",
            c: {
              etudiant: {
                t: "d",
                c: {
                  "projets": { t: "d", c: {} },
                  "Documents": { t: "d", c: {} },
                  "Images": { t: "d", c: {} },
                },
              },
            },
          },
        },
      },
      home: ["home", "etudiant"],
      cwd: ["home", "etudiant"],

      git: {
        repoRoot: null,            // chemin (segments) du dépôt une fois cloné
        configured: false,
        userName: null,
        userEmail: null,
        branch: "main",
        branches: ["main"],
        tracked: [],               // fichiers suivis & propres (relatifs au dépôt)
        staged: [],                // fichiers indexés (git add)
        commits: [],               // journal local (plus récent en premier)
        pushedBranches: [],        // branches existant sur origin
        upstreams: {},             // branche -> a un suivi distant
        unpushed: 0,               // commits locaux pas encore poussés (branche courante)
        behind: 0,                 // commits sur origin/main pas encore récupérés
      },

      remote: {
        teammatePushPending: false, // le coéquipier vient de pousser (à récupérer)
        teammatePulled: false,      // l'as-tu récupérée via git pull ?
        pr: null,                   // { titre, desc, reviewer, etat }
      },

      // état de fusion (chapitre bonus : résolution de conflit)
      merge: null, // { pending, conflict, resolved, file }

      flags: {
        statusSeen: false,
        pageValid: false,
        committedByPlayer: false,
        mergedPulled: false,
        // chapitre bonus
        pushRejectedSeen: false,
        conflictPulled: false,
        conflictResolved: false,
        conflictPushed: false,
      },
    };
  };

  /* ================================================================
     Utilitaires : système de fichiers
     ================================================================ */
  function tokenize(s) {
    const out = []; let cur = ""; let q = null;
    for (const ch of String(s).trim()) {
      if (q) { if (ch === q) q = null; else cur += ch; }
      else if (ch === '"' || ch === "'") q = ch;
      else if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ""; } }
      else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  function nodeAt(state, segs) {
    let node = state.fs;
    for (const s of segs) {
      if (!node || node.t !== "d" || !node.c[s]) return null;
      node = node.c[s];
    }
    return node;
  }

  // résout un chemin (string) en segments absolus, ou renvoie {error}
  function resolvePath(state, p) {
    let segs;
    if (p === undefined || p === "") segs = state.cwd.slice();   // sans argument = dossier courant
    else if (p === "~") segs = state.home.slice();
    else if (p === "/") segs = [];
    else if (p.startsWith("~/")) segs = state.home.concat(p.slice(2).split("/"));
    else if (p.startsWith("/")) segs = p.slice(1).split("/");
    else segs = state.cwd.concat(p.split("/"));

    const out = [];
    for (const part of segs) {
      if (part === "" || part === ".") continue;
      if (part === "..") { if (out.length) out.pop(); continue; }
      out.push(part);
    }
    return { segs: out };
  }

  function pathString(state, segs) {
    // affiche ~ pour le dossier perso
    const home = state.home;
    if (segs.length >= home.length && home.every((h, i) => segs[i] === h)) {
      const rest = segs.slice(home.length);
      return "~" + (rest.length ? "/" + rest.join("/") : "");
    }
    return "/" + segs.join("/");
  }
  Jeu.pathString = pathString;

  function inRepo(state) {
    const r = state.git.repoRoot;
    if (!r) return false;
    return state.cwd.length >= r.length && r.every((s, i) => state.cwd[i] === s);
  }
  Jeu.inRepo = inRepo;

  function repoNode(state) {
    return state.git.repoRoot ? nodeAt(state, state.git.repoRoot) : null;
  }

  // liste récursive des fichiers du dépôt (chemins relatifs)
  function enumerateRepoFiles(state) {
    const root = repoNode(state);
    const out = [];
    (function walk(node, prefix) {
      if (!node || node.t !== "d") return;
      for (const name of Object.keys(node.c)) {
        const child = node.c[name];
        const rel = prefix ? prefix + "/" + name : name;
        if (child.t === "f") out.push(rel);
        else walk(child, rel);
      }
    })(root, "");
    return out;
  }
  Jeu.enumerateRepoFiles = enumerateRepoFiles;

  /* ================================================================
     Statut Git (utilisé par `git status` ET le panneau latéral)
     ================================================================ */
  function computeStatus(state) {
    const g = state.git;
    const all = g.repoRoot ? enumerateRepoFiles(state) : [];
    const staged = g.staged.slice();
    const untracked = all.filter((f) => !g.tracked.includes(f) && !g.staged.includes(f));
    return {
      inRepo: !!g.repoRoot,
      branch: g.branch,
      staged,
      untracked,
      clean: staged.length === 0 && untracked.length === 0,
      commits: g.commits,
      unpushed: g.unpushed,
      behind: g.behind,
      pushed: g.pushedBranches.includes(g.branch),
    };
  }
  Jeu.computeStatus = computeStatus;

  /* ================================================================
     Invite (prompt) du terminal
     ================================================================ */
  Jeu.promptString = function (state) {
    const path = pathString(state, state.cwd);
    const branch = inRepo(state) ? ` (${state.git.branch})` : "";
    return `etudiant@machine:${path}${branch}$`;
  };

  /* ================================================================
     Petites fabriques de lignes de sortie
     ================================================================ */
  const L = (text, cls) => ({ text, cls: cls || "" });
  const tip = (text) => ({ text: "💡 " + text, cls: "t-tip" });

  function randHash() {
    return Math.random().toString(16).slice(2, 9);
  }

  /* ================================================================
     Qualité d'un message de commit (coaching bienveillant, non-bloquant)
     Renvoie { faible, conseil } — sert juste à afficher une astuce.
     ================================================================ */
  const MSG_GENERIQUES = new Set([
    "test", "tests", "update", "updates", "maj", "wip", "commit", "commits",
    "fix", "aaa", "azerty", "truc", "modif", "modifs", "change", "changes",
    "ok", "done", ".", "...", "x", "xx", "xxx",
  ]);
  Jeu.assessCommitMessage = function (msg) {
    const m = String(msg || "").trim();
    const bas = m.toLowerCase();
    if (m.length < 10) {
      return { faible: true, conseil: "ton message est un peu court : décris l'action, ex. « Ajout de la page contact »." };
    }
    if (MSG_GENERIQUES.has(bas)) {
      return { faible: true, conseil: "« " + m + " » est trop vague : dis ce que tu as fait, ex. « Ajout de la page contact »." };
    }
    return { faible: false, conseil: "" };
  };

  /* ================================================================
     Validation du contenu d'une page (niveau "créer ta page")
     ================================================================ */
  Jeu.validatePageContent = function (content) {
    const c = (content || "").toLowerCase();
    const manques = [];
    if (!c.includes("<!doctype html")) manques.push("la déclaration <!doctype html>");
    if (!c.includes("bootstrap")) manques.push("le lien vers Bootstrap (css/bootstrap.min.css)");
    if (!c.includes("<nav")) manques.push("une barre de navigation <nav> (avec la classe active sur ta page)");
    if (!c.includes("active")) manques.push('la classe "active" sur le lien de ta page dans le menu');
    if (!c.includes("<footer")) manques.push("un pied de page <footer>");
    if (manques.length === 0) return { ok: true };
    return { ok: false, manques };
  };

  // squelette proposé par le bouton "Insérer un squelette"
  Jeu.pageBoilerplate = function (state) {
    const p = state.perso;
    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${p.titrePage} — Site web d'équipe</title>
  <link rel="stylesheet" href="css/bootstrap.min.css">
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <nav class="navbar navbar-expand-lg navbar-dark" style="background:#0f172a">
    <div class="container">
      <a class="navbar-brand" href="index.html">Mon Site</a>
      <ul class="navbar-nav">
        <li class="nav-item"><a class="nav-link" href="index.html">Accueil</a></li>
        <li class="nav-item"><a class="nav-link" href="apropos.html">À propos</a></li>
        <li class="nav-item"><a class="nav-link" href="liens.html">Liens</a></li>
        <!-- la classe "active" marque la page courante -->
        <li class="nav-item"><a class="nav-link active" href="${p.page}">${p.titrePage}</a></li>
      </ul>
    </div>
  </nav>

  <header class="hero-page text-center py-5">
    <h1 class="display-4">${p.titrePage}</h1>
    <p class="lead">Bienvenue sur notre site web d'équipe.</p>
  </header>

  <main class="container my-4">
    <!-- TODO : ${p.titrePage === "Contact" ? "ajoute un formulaire de contact" : "complète cette page"} -->
  </main>

  <footer class="text-center py-4" style="background:#2563eb;color:#fff">
    © 2026 Site web d'équipe
  </footer>

  <script src="js/bootstrap.bundle.min.js"></script>
</body>
</html>`;
  };

  // écrit un fichier (chemin relatif au dépôt), en créant les dossiers manquants
  Jeu.writeFile = function (state, relPath, content) {
    const root = repoNode(state);
    if (!root) return false;
    const parts = relPath.split("/").filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      if (!node.c[seg] || node.c[seg].t !== "d") node.c[seg] = { t: "d", c: {} };
      node = node.c[seg];
    }
    node.c[parts[parts.length - 1]] = { t: "f", content };
    return true;
  };

  // lit un fichier du dépôt (ou null)
  Jeu.readFile = function (state, relPath) {
    const root = repoNode(state);
    if (!root) return null;
    const parts = relPath.split("/").filter(Boolean);
    let node = root;
    for (const seg of parts) {
      if (!node || node.t !== "d" || !node.c[seg]) return null;
      node = node.c[seg];
    }
    return node && node.t === "f" ? (node.content || "") : null;
  };

  // écrit la page du joueur dans le dépôt
  Jeu.writePlayerPage = function (state, content) {
    return Jeu.writeFile(state, state.perso.page, content);
  };

  /* ================================================================
     Approuver & fusionner la Pull Request (depuis le panneau GitHub)
     ================================================================ */
  Jeu.approveAndMerge = function (state) {
    if (!state.remote.pr) return false;
    state.remote.pr.etat = "merged";
    state.remote.teammatePushed = true; // (au cas où)
    state.git.behind = 1;               // la fusion ajoute ta page sur origin/main
    return true;
  };

  /* ================================================================
     CHAPITRE BONUS : le conflit de fusion
     Scénario fidèle à la vraie vie : toi et un coéquipier modifiez le
     MÊME fichier partagé (liens.html). Le coéquipier a poussé avant toi,
     ton push est refusé → git pull → conflit → résolution → push.
     ================================================================ */
  // le lien ajouté par le joueur, et celui ajouté par le coéquipier (pour la collision)
  const LIEN_JOUEUR = '<li><a href="https://developer.mozilla.org">MDN Web Docs</a></li>';
  const LIEN_COEQUIPIER = '<li><a href="https://getbootstrap.com">Documentation Bootstrap</a></li>';

  function liensHtml(milieu) {
    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Liens utiles — Site web d'équipe</title>
  <link rel="stylesheet" href="css/bootstrap.min.css">
</head>
<body>
  <h1>Liens utiles</h1>
  <ul class="liste-liens">
${milieu}
  </ul>
  <footer>© Site web d'équipe</footer>
</body>
</html>`;
  }

  // s'assure qu'un dépôt prêt à l'emploi existe (pour jouer le bonus sans tout refaire)
  Jeu.ensureRepoReady = function (state) {
    if (!state.git.repoRoot) {
      const projets = nodeAt(state, state.home.concat(["projets"]));
      if (projets && !projets.c["site-web"]) projets.c["site-web"] = freshRepoTree();
      state.git.repoRoot = state.home.concat(["projets", "site-web"]);
      state.git.tracked = REPO_TRACKED.slice();
      state.git.commits = REPO_COMMITS.slice();
      state.git.branches = ["main"];
      state.git.pushedBranches = ["main"];
      state.git.upstreams = { main: true };
    }
    state.cwd = state.git.repoRoot.slice();
    state.git.configured = true;
    state.git.userName = state.git.userName || state.perso.nom;
    state.git.userEmail = state.git.userEmail || state.perso.email;
  };

  // met en place le scénario de conflit (appelé au début du niveau bonus 1)
  Jeu.setupConflictScenario = function (state) {
    Jeu.ensureRepoReady(state);
    const g = state.git;
    const shared = "equipe/liens";
    const prenom = state.perso.prenom;

    if (!g.branches.includes(shared)) g.branches.push(shared);
    g.branch = shared;
    if (!g.pushedBranches.includes(shared)) g.pushedBranches.push(shared);
    g.upstreams[shared] = true;

    // TA version locale de la page de liens (déjà commitée de ton côté)
    Jeu.writeFile(state, "liens.html", liensHtml("    " + LIEN_JOUEUR));
    g.commits.unshift({ hash: randHash(), msg: "Liens : ajout de mon lien", author: prenom });
    g.unpushed = 1;

    // ton coéquipier a poussé SA version sur la même branche, AVANT toi
    g.behind = 1;
    state.merge = { pending: true, conflict: false, resolved: false, file: "liens.html" };
    state.flags.pushRejectedSeen = false;
    state.flags.conflictPulled = false;
    state.flags.conflictResolved = false;
    state.flags.conflictPushed = false;
  };

  // écrit liens.html AVEC les marqueurs de conflit (après le git pull)
  function writeConflictMarkers(state) {
    const autre = state.perso.autreNom;
    const milieu =
      "<<<<<<< HEAD (ta version)\n" +
      "    " + LIEN_JOUEUR + "\n" +
      "=======\n" +
      "    " + LIEN_COEQUIPIER + "\n" +
      ">>>>>>> origin/equipe/liens (version de " + autre + ")";
    Jeu.writeFile(state, "liens.html", liensHtml(milieu));
  }

  // valide la résolution d'un conflit (plus aucun marqueur)
  Jeu.validateConflictResolution = function (content) {
    const c = content || "";
    if (c.includes("<<<<<<<") || c.includes("=======") || c.includes(">>>>>>>")) {
      return { ok: false, reason: "Il reste des marqueurs de conflit (<<<<<<<, =======, >>>>>>>). Supprime-les en gardant le contenu que tu veux garder." };
    }
    return { ok: true };
  };

  /* ================================================================
     EXÉCUTION D'UNE COMMANDE
     Renvoie { lines:[...], action?:{...} }
     action peut être : { type:'clear' } ou { type:'openEditor', file }
     ================================================================ */
  Jeu.exec = function (state, raw) {
    const input = String(raw).trim();
    if (!input) return { lines: [] };

    const toks = tokenize(input);
    const cmd = toks[0];

    switch (cmd) {
      case "help": return cmdHelp();
      case "clear": return { lines: [], action: { type: "clear" } };
      case "pwd": return { lines: [L(pathString(state, state.cwd))] };
      case "ls": return cmdLs(state, toks);
      case "cd": return cmdCd(state, toks);
      case "cat": return cmdCat(state, toks);
      case "touch": return cmdTouch(state, toks);
      case "mkdir": return cmdMkdir(state, toks);
      case "edit":
      case "code":
      case "nano":
      case "vim": return cmdEdit(state, toks);
      case "git": return cmdGit(state, toks, input);
      default:
        return {
          lines: [
            L(`bash : ${cmd} : commande introuvable`, "t-err"),
            tip("Dans ce jeu, les commandes utiles sont surtout celles qui commencent par « git ». Tape « help » pour voir la liste."),
          ],
        };
    }
  };

  /* --------------------------- help --------------------------- */
  function cmdHelp() {
    return {
      lines: [
        L("Commandes disponibles :", "t-info"),
        L("  Terminal : pwd, ls, ls -a, cd <dossier>, cd .., cat <fichier>, touch, mkdir, clear"),
        L("  Éditeur  : edit <fichier>   (ouvre un éditeur pour écrire ta page)"),
        L("  Git      : git --version, git config, git clone, git status, git branch,"),
        L("             git switch, git add, git commit, git log, git pull, git push"),
        L(""),
        tip("Bloqué ? Clique sur « 💡 Indice » en haut à droite."),
      ],
    };
  }

  /* --------------------------- ls --------------------------- */
  function cmdLs(state, toks) {
    const showAll = toks.includes("-a") || toks.includes("-la") || toks.includes("-al");
    const target = toks.find((t, i) => i > 0 && !t.startsWith("-"));
    const r = resolvePath(state, target);
    const node = nodeAt(state, r.segs);
    if (!node) return { lines: [L(`ls : ${target} : aucun fichier ou dossier de ce type`, "t-err")] };
    if (node.t === "f") return { lines: [L(target)] };

    let names = Object.keys(node.c);
    if (showAll && state.git.repoRoot &&
        r.segs.length === state.git.repoRoot.length &&
        state.git.repoRoot.every((s, i) => r.segs[i] === s)) {
      names = [".git"].concat(names);
    }
    names.sort();
    if (names.length === 0) return { lines: [L("(dossier vide)", "t-dim")] };

    const lines = names.map((n) => {
      const child = node.c[n];
      const isDir = n === ".git" || (child && child.t === "d");
      return L(isDir ? n + "/" : n, isDir ? "t-info" : "");
    });
    return { lines };
  }

  /* --------------------------- cd --------------------------- */
  function cmdCd(state, toks) {
    const target = toks[1] || "~";   // « cd » sans argument = retour au dossier perso
    const r = resolvePath(state, target);
    const node = nodeAt(state, r.segs);
    if (!node) return { lines: [L(`cd : ${target} : aucun dossier de ce type`, "t-err"),
      tip("Vérifie le nom avec « ls ». Pour remonter d'un dossier : « cd .. »")] };
    if (node.t !== "d") return { lines: [L(`cd : ${target} : ce n'est pas un dossier`, "t-err")] };
    state.cwd = r.segs;
    return { lines: [] };
  }

  /* --------------------------- cat --------------------------- */
  function cmdCat(state, toks) {
    const target = toks[1];
    if (!target) return { lines: [L("cat : il manque le nom du fichier", "t-err")] };
    const r = resolvePath(state, target);
    const node = nodeAt(state, r.segs);
    if (!node) return { lines: [L(`cat : ${target} : aucun fichier de ce type`, "t-err")] };
    if (node.t === "d") return { lines: [L(`cat : ${target} : c'est un dossier`, "t-err")] };
    return { lines: (node.content || "").split("\n").map((l) => L(l)) };
  }

  /* --------------------------- touch --------------------------- */
  function cmdTouch(state, toks) {
    const target = toks[1];
    if (!target) return { lines: [L("touch : il manque le nom du fichier", "t-err")] };
    const r = resolvePath(state, target);
    const parent = nodeAt(state, r.segs.slice(0, -1));
    const name = r.segs[r.segs.length - 1];
    if (!parent || parent.t !== "d") return { lines: [L(`touch : impossible de créer ${target}`, "t-err")] };
    if (!parent.c[name]) parent.c[name] = { t: "f", content: "" };
    const lines = [];
    if (target.endsWith(".html")) {
      lines.push(tip(`Fichier créé, mais vide. Pour écrire ta page, utilise plutôt : edit ${name}`));
    }
    return { lines };
  }

  /* --------------------------- mkdir --------------------------- */
  function cmdMkdir(state, toks) {
    const target = toks[1];
    if (!target) return { lines: [L("mkdir : il manque le nom du dossier", "t-err")] };
    const r = resolvePath(state, target);
    const parent = nodeAt(state, r.segs.slice(0, -1));
    const name = r.segs[r.segs.length - 1];
    if (!parent || parent.t !== "d") return { lines: [L(`mkdir : impossible de créer ${target}`, "t-err")] };
    parent.c[name] = { t: "d", c: {} };
    return { lines: [] };
  }

  /* --------------------------- edit --------------------------- */
  function cmdEdit(state, toks) {
    const target = toks[1];
    if (!target) return { lines: [L("Indique le fichier à éditer, par ex. : edit " + state.perso.page, "t-err")] };
    if (!inRepo(state)) {
      return { lines: [L("Tu n'es pas dans le dépôt.", "t-err"),
        tip("Place-toi dans le dossier du projet d'abord : cd site-web")] };
    }
    return { lines: [L(`Ouverture de l'éditeur pour ${target}…`, "t-dim")], action: { type: "openEditor", file: target } };
  }

  /* ================================================================
     GIT
     ================================================================ */
  function cmdGit(state, toks, raw) {
    const sub = toks[1];
    const g = state.git;

    if (!sub) return { lines: [L("usage : git <commande> …", "t-warn"), tip("Essaie « git status » pour voir où tu en es.")] };

    switch (sub) {
      case "--version":
      case "version":
        return { lines: [L("git version 2.43.0")] };

      case "config": return gitConfig(state, toks, raw);
      case "clone": return gitClone(state, toks);
      case "status": return gitStatus(state);
      case "branch": return gitBranch(state, toks);
      case "switch": return gitSwitch(state, toks);
      case "checkout": return gitCheckout(state, toks);
      case "add": return gitAdd(state, toks);
      case "commit": return gitCommit(state, toks, raw);
      case "log": return gitLog(state, toks);
      case "pull": return gitPull(state, toks);
      case "push": return gitPush(state, toks);
      case "remote": return gitRemote(state, toks);
      case "diff": return gitDiff(state);
      case "init":
        return { lines: [L("Pas besoin de « git init » ici : le dépôt existe déjà sur GitHub.", "t-warn"),
          tip("Pour récupérer un dépôt existant, on utilise « git clone ».")] };
      default:
        return { lines: [L(`git : « ${sub} » n'est pas une commande git.`, "t-err"),
          tip("Commandes utiles : status, add, commit, switch, pull, push, clone, config.")] };
    }
  }

  /* --------------------------- git config --------------------------- */
  function gitConfig(state, toks, raw) {
    const g = state.git;
    const args = toks.slice(2).filter((t) => t !== "--global");
    const key = args[0];
    const value = args.slice(1).join(" ");

    if (!key) return { lines: [L("usage : git config --global user.name \"Ton Nom\"", "t-warn")] };

    if (key === "user.name") {
      if (!value) return { lines: [L(g.userName || "", g.userName ? "" : "t-dim")] };
      g.userName = value;
      if (g.userName && g.userEmail) g.configured = true;
      return { lines: [L(`Nom enregistré : ${value}`, "t-ok")] };
    }
    if (key === "user.email") {
      if (!value) return { lines: [L(g.userEmail || "", g.userEmail ? "" : "t-dim")] };
      g.userEmail = value;
      if (g.userName && g.userEmail) g.configured = true;
      return { lines: [L(`E-mail enregistré : ${value}`, "t-ok")] };
    }
    return { lines: [L(`(clé « ${key} » ignorée dans ce jeu)`, "t-dim")] };
  }

  /* --------------------------- git clone --------------------------- */
  function gitClone(state, toks) {
    const url = toks[2];
    if (!url) return { lines: [L("usage : git clone <url>", "t-warn"),
      tip("Copie l'URL depuis le bouton vert « Code » sur GitHub.")] };

    if (!/site-web/i.test(url)) {
      return { lines: [L(`fatal : impossible d'accéder à « ${url} »`, "t-err"),
        tip("Ce n'est pas le bon dépôt. On clone : https://github.com/equipe-demo/site-web.git")] };
    }

    const parent = nodeAt(state, state.cwd);
    if (!parent || parent.t !== "d") {
      return { lines: [L("Impossible de cloner ici.", "t-err")] };
    }
    if (parent.c["site-web"]) {
      return { lines: [L("fatal : le dossier de destination « site-web » existe déjà.", "t-err"),
        tip("Tu l'as déjà cloné ! Entre dedans avec : cd site-web")] };
    }

    // crée le dépôt
    parent.c["site-web"] = freshRepoTree();
    state.git.repoRoot = state.cwd.concat(["site-web"]);
    state.git.tracked = REPO_TRACKED.slice();
    state.git.commits = REPO_COMMITS.slice();
    state.git.branch = "main";
    state.git.branches = ["main"];
    state.git.pushedBranches = ["main"];
    state.git.upstreams = { main: true };

    return {
      lines: [
        L("Clonage dans « site-web »...", "t-info"),
        L("remote: Enumerating objects: 24, done."),
        L("remote: Counting objects: 100% (24/24), done."),
        L("remote: Compressing objects: 100% (18/18), done."),
        L("Receiving objects: 100% (24/24), 18.42 KiB | 1.20 MiB/s, done."),
        L("Resolving deltas: 100% (4/4), done.", "t-ok"),
        tip("Le projet est sur ta machine. Entre dans le dossier : cd site-web"),
      ],
    };
  }

  /* --------------------------- git status --------------------------- */
  function gitStatus(state) {
    if (!state.git.repoRoot) return notInRepo();
    if (!inRepo(state)) return outsideRepoDir(state);

    state.flags.statusSeen = true;
    const s = computeStatus(state);
    const lines = [L(`Sur la branche ${s.branch}`, "t-branch")];

    // conflit de fusion en cours
    if (state.merge && state.merge.conflict) {
      lines.push(L("Vous avez des chemins non fusionnés.", "t-warn"));
      lines.push(L('  (réglez les conflits puis lancez "git commit")', "t-dim"));
      lines.push(L('  (utilisez "git merge --abort" pour annuler la fusion)', "t-dim"));
      lines.push(L("Chemins non fusionnés :", "t-err"));
      lines.push(L('  (utilisez "git add <fichier>..." pour marquer la résolution)', "t-dim"));
      lines.push(L("        modifié des deux côtés :  " + state.merge.file, "t-err"));
      if (state.merge.resolved) {
        lines.push(tip("Marqueurs retirés : il reste à faire « git add " + state.merge.file + " » puis « git commit »."));
      }
      return { lines };
    }

    if (s.behind > 0) lines.push(L(`Votre branche est en retard de ${s.behind} commit sur 'origin/main'.`, "t-warn"));
    if (s.unpushed > 0 && s.branch !== "main") {
      lines.push(L(`Votre branche ${s.branch} a ${s.unpushed} commit en avance.`, "t-info"));
    }

    if (s.staged.length) {
      lines.push(L("Modifications qui seront validées (staged) :", "t-ok"));
      s.staged.forEach((f) => lines.push(L("        nouveau fichier :   " + f, "t-ok")));
    }
    if (s.untracked.length) {
      lines.push(L("Fichiers non suivis :", "t-err"));
      lines.push(L('  (utilisez "git add <fichier>..." pour inclure dans ce qui sera validé)', "t-dim"));
      s.untracked.forEach((f) => lines.push(L("        " + f, "t-err")));
    }
    if (s.clean) {
      lines.push(L("rien à valider, la copie de travail est propre", "t-dim"));
    }
    return { lines };
  }

  // mêmes règles que « git check-ref-format --branch »
  function isValidBranchName(name) {
    if (!name || name === "@" || name.startsWith("-")) return false;
    if (/[\x00-\x20\x7f~^:?*[\\]/.test(name)) return false;
    if (name.includes("..") || name.includes("@{") || name.includes("//")) return false;
    if (name.startsWith("/") || name.endsWith("/") || name.endsWith(".")) return false;
    return name.split("/").every((part) => !part.startsWith(".") && !part.endsWith(".lock"));
  }
  Jeu.isValidBranchName = isValidBranchName;

  function invalidBranchName(name) {
    return { lines: [L(`fatal : « ${name} » n'est pas un nom de branche valide.`, "t-err"),
      tip("Un nom de branche n'a ni espace ni caractères spéciaux (~ ^ : ? * [ \\ ..). Exemple : prenom/page-contact")] };
  }

  /* --------------------------- git branch --------------------------- */
  function gitBranch(state, toks) {
    if (!requireRepo(state)) return notInRepo();
    const name = toks[2];
    if (name && !name.startsWith("-")) {
      // créer une branche sans changer dessus
      if (!isValidBranchName(name)) return invalidBranchName(name);
      if (state.git.branches.includes(name)) return { lines: [L(`fatal : une branche nommée « ${name} » existe déjà.`, "t-err")] };
      state.git.branches.push(name);
      return { lines: [tip(`Branche « ${name} » créée. Pour basculer dessus : git switch ${name}  (ou crée+bascule d'un coup : git switch -c ${name})`)] };
    }
    // liste
    const lines = state.git.branches.map((b) =>
      L((b === state.git.branch ? "* " : "  ") + b, b === state.git.branch ? "t-ok" : ""));
    return { lines };
  }

  /* --------------------------- git switch --------------------------- */
  function gitSwitch(state, toks) {
    if (!requireRepo(state)) return notInRepo();
    const create = toks.includes("-c") || toks.includes("-C");
    const name = toks.slice(2).find((t) => !t.startsWith("-"));
    if (!name) return { lines: [L("usage : git switch <branche>   (ou : git switch -c <nouvelle-branche>)", "t-warn")] };

    if (create) {
      if (!isValidBranchName(name)) return invalidBranchName(name);
      if (state.git.branches.includes(name)) return { lines: [L(`fatal : la branche « ${name} » existe déjà.`, "t-err"),
        tip(`Elle existe déjà : bascule simplement avec « git switch ${name} » (sans -c).`)] };
      state.git.branches.push(name);
      state.git.branch = name;
      return { lines: [L(`Basculé sur la nouvelle branche « ${name} »`, "t-ok"),
        tip("Tu travailles maintenant à l'écart de main : tes modifs n'affecteront personne tant que tu n'as pas fait de Pull Request.")] };
    }

    if (!state.git.branches.includes(name)) {
      return { lines: [L(`fatal : la branche « ${name} » n'existe pas.`, "t-err"),
        tip(`Pour créer ET basculer en même temps, ajoute -c : git switch -c ${name}`)] };
    }
    state.git.branch = name;
    return { lines: [L(`Basculé sur la branche « ${name} »`, "t-ok")] };
  }

  /* --------------------------- git checkout (équivalent) --------------------------- */
  function gitCheckout(state, toks) {
    if (!requireRepo(state)) return notInRepo();
    // git checkout -b x  ==  git switch -c x
    if (toks.includes("-b")) {
      const name = toks.slice(2).find((t) => !t.startsWith("-"));
      return gitSwitch(state, ["git", "switch", "-c", name]);
    }
    const name = toks.slice(2).find((t) => !t.startsWith("-"));
    return gitSwitch(state, ["git", "switch", name]);
  }

  /* --------------------------- git add --------------------------- */
  function gitAdd(state, toks) {
    if (!requireRepo(state) || !inRepo(state)) return requireRepo(state) ? outsideRepoDir(state) : notInRepo();
    const target = toks[2];
    if (!target) return { lines: [L("Indique quoi ajouter, par ex. : git add " + state.perso.page, "t-warn"),
      tip("Astuce : « git add . » indexe tout d'un coup.")] };

    // cas spécial : fichier en conflit de fusion
    if (state.merge && state.merge.conflict &&
        (target === state.merge.file || target === "." || target === "-A" || target === "--all")) {
      if (!state.merge.resolved) {
        return { lines: [L("error: il reste des conflits non résolus dans " + state.merge.file, "t-err"),
          tip("Ouvre le fichier et retire les marqueurs de conflit d'abord : edit " + state.merge.file)] };
      }
      state.merge.conflict = false;
      if (!state.git.staged.includes(state.merge.file)) state.git.staged.push(state.merge.file);
      return { lines: [L(`« ${state.merge.file} » marqué comme résolu et indexé.`, "t-ok"),
        tip("Termine la fusion avec : git commit")] };
    }

    const status = computeStatus(state);
    const candidates = status.untracked;

    if (target === "." || target === "-A" || target === "--all") {
      if (candidates.length === 0) return { lines: [L("Rien de nouveau à indexer.", "t-dim")] };
      candidates.forEach((f) => state.git.staged.push(f));
      return { lines: [L(`${candidates.length} fichier(s) indexé(s).`, "t-ok"),
        tip("Vérifie avec « git status » : ils doivent apparaître en vert.")] };
    }

    // un fichier précis
    if (state.git.staged.includes(target)) return { lines: [L("Déjà indexé.", "t-dim")] };
    if (!candidates.includes(target)) {
      // existe-t-il du tout ?
      const exists = enumerateRepoFiles(state).includes(target);
      if (!exists) return { lines: [L(`fatal : le chemin « ${target} » ne correspond à aucun fichier`, "t-err"),
        tip("Vérifie le nom avec « ls ». As-tu bien créé/enregistré ta page avec « edit " + state.perso.page + " » ?")] };
      return { lines: [L("Rien à indexer pour ce fichier (déjà à jour).", "t-dim")] };
    }
    state.git.staged.push(target);
    return { lines: [L(`« ${target} » indexé.`, "t-ok"),
      tip("Il est passé dans la zone d'index (staging). Prochaine étape : git commit -m \"…\"")] };
  }

  /* --------------------------- git commit --------------------------- */
  function gitCommit(state, toks, raw) {
    if (!requireRepo(state) || !inRepo(state)) return requireRepo(state) ? outsideRepoDir(state) : notInRepo();
    const g = state.git;

    if (!g.configured) {
      return { lines: [L("*** Merci d'indiquer qui tu es à Git.", "t-err"),
        tip('Configure ton identité : git config --global user.name "Ton Nom"  puis  git config --global user.email "toi@mail.fr"')] };
    }

    // commit de fusion (le fichier en conflit a été résolu puis indexé)
    const merging = state.merge && !state.merge.conflict && g.staged.includes(state.merge.file);

    const mi = toks.indexOf("-m");
    let msg = mi !== -1 ? toks[mi + 1] : null;

    if (merging) {
      if (!msg) msg = "Merge branch 'origin/equipe/liens' (fusion de la page de liens)"; // message auto, comme git
    } else {
      if (mi === -1) {
        return { lines: [L("Aucun message de commit fourni.", "t-err"),
          tip('Un commit doit avoir un message : git commit -m "Ajout de la page contact"')] };
      }
      if (!msg) {
        return { lines: [L("L'option -m attend un message.", "t-err"),
          tip('Mets ton message entre guillemets : git commit -m "Ajout de la page contact"')] };
      }
      // guillemets oubliés ? (heuristique douce)
      if (!/["']/.test(raw)) {
        return { lines: [L("hint : mets ton message entre guillemets.", "t-warn"),
          tip('Exemple : git commit -m "Ajout de la page ' + state.perso.titrePage.toLowerCase() + '"')] };
      }
      if (g.staged.length === 0) {
        const status = computeStatus(state);
        if (status.untracked.length) {
          return { lines: [L("Aucune modification ajoutée au commit.", "t-err"),
            tip("Tu as oublié « git add » ! Indexe d'abord ta page : git add " + state.perso.page)] };
        }
        return { lines: [L("rien à valider, la copie de travail est propre", "t-dim")] };
      }
    }

    // crée le commit
    const hash = randHash();
    const n = g.staged.length;
    g.staged.forEach((f) => { if (!g.tracked.includes(f)) g.tracked.push(f); });
    g.commits.unshift({ hash, msg, author: state.perso.nom.split(" ")[0] });
    g.staged = [];
    g.unpushed += 1;
    if (g.commits.some((c) => state.perso.nom.startsWith(c.author))) state.flags.committedByPlayer = true;

    if (merging) {
      state.merge = null; // fusion terminée
      return { lines: [
        L(`[${g.branch} ${hash}] ${msg}`, "t-ok"),
        tip("Conflit résolu et fusion enregistrée ! Dernière étape : pousse le résultat avec git push"),
      ] };
    }

    const lines = [
      L(`[${g.branch} ${hash}] ${msg}`, "t-ok"),
      L(` ${n} fichier(s) modifié(s)`),
    ];
    // coaching bienveillant : on encourage un message clair, sans bloquer
    const qualite = Jeu.assessCommitMessage(msg);
    if (qualite.faible) lines.push(tip("Astuce : " + qualite.conseil));
    lines.push(tip("Ton commit est enregistré… mais seulement sur TA machine. Pour le partager : git push"));
    return { lines };
  }

  /* --------------------------- git log --------------------------- */
  function gitLog(state, toks) {
    if (!requireRepo(state)) return notInRepo();
    const oneline = toks.includes("--oneline");
    const lines = [];
    state.git.commits.forEach((c) => {
      if (oneline) lines.push(L(`${c.hash} ${c.msg}`, "t-info"));
      else {
        lines.push(L(`commit ${c.hash}${c.hash === state.git.commits[0].hash ? " (HEAD -> " + state.git.branch + ")" : ""}`, "t-warn"));
        lines.push(L(`Author: ${c.author}`));
        lines.push(L("    " + c.msg));
        lines.push(L(""));
      }
    });
    return { lines };
  }

  /* --------------------------- git pull --------------------------- */
  function gitPull(state, toks) {
    if (!requireRepo(state) || !inRepo(state)) return requireRepo(state) ? outsideRepoDir(state) : notInRepo();
    const g = state.git;

    // sur une branche perso sans suivi distant
    if (g.branch !== "main" && !g.upstreams[g.branch]) {
      return { lines: [L("There is no tracking information for the current branch.", "t-err"),
        L("Votre branche n'a pas encore de branche distante associée.", "t-dim"),
        tip("Pour récupérer les nouveautés de l'équipe, reviens d'abord sur main : git switch main")] };
    }

    // Chapitre bonus : un coéquipier a poussé sur la même branche → CONFLIT
    if (state.merge && state.merge.pending && g.behind > 0) {
      g.behind = 0;
      state.merge.pending = false;
      state.merge.conflict = true;
      state.flags.conflictPulled = true;
      writeConflictMarkers(state);
      g.commits.unshift({ hash: randHash(), msg: "Liens : lien de " + state.perso.autreNom, author: state.perso.autreNom });
      return { lines: [
        L("Depuis https://github.com/equipe-demo/site-web", "t-dim"),
        L("   a17b8e0..b22c9d1  equipe/liens -> origin/equipe/liens", "t-dim"),
        L("Auto-fusion de liens.html", "t-info"),
        L("CONFLIT (contenu) : conflit de fusion dans liens.html", "t-err"),
        L("La fusion automatique a échoué ; réglez les conflits puis validez le résultat.", "t-warn"),
        tip("Ouvre le fichier pour voir le conflit : edit liens.html"),
      ] };
    }

    if (g.branch === "main" && g.behind > 0) {
      const root = repoNode(state);
      const p = state.perso;

      // Cas 1 : un coéquipier a poussé sa page → on la récupère
      if (state.remote.teammatePushPending && !state.remote.teammatePulled) {
        g.behind = 0;
        state.remote.teammatePushPending = false;
        state.remote.teammatePulled = true;
        if (root && !root.c[p.autrePage]) {
          root.c[p.autrePage] = { t: "f", content: "<!doctype html><!-- page de " + p.autreNom + " -->" };
          g.tracked.push(p.autrePage);
        }
        g.commits.unshift({ hash: randHash(), msg: "Ajout de la page " + p.autrePage, author: p.autreNom });
        return { lines: [
          L("Depuis https://github.com/equipe-demo/site-web", "t-dim"),
          L("Mise à jour a17b8e0..d4e5f6a", "t-dim"),
          L("Fast-forward", "t-info"),
          L(` ${p.autrePage} | nouveau fichier`, "t-ok"),
          tip(`${p.autreNom} avait poussé sa page ${p.autrePage} : tu l'as maintenant ! Reviens sur ta branche : git switch ${p.branche}`),
        ] };
      }

      // Cas 2 : ta Pull Request a été fusionnée → on récupère main à jour
      if (state.remote.pr && state.remote.pr.etat === "merged" && !state.flags.mergedPulled) {
        g.behind = 0;
        state.flags.mergedPulled = true;
        g.commits.unshift({ hash: randHash(), msg: "Merge pull request : " + p.page, author: p.nom.split(" ")[0] });
        return { lines: [
          L("Depuis https://github.com/equipe-demo/site-web", "t-dim"),
          L("Fast-forward", "t-info"),
          L(` ${p.page} fusionné dans main 🎉`, "t-ok"),
        ] };
      }

      g.behind = 0;
    }

    return { lines: [L("Déjà à jour.", "t-ok")] };
  }

  /* --------------------------- git push --------------------------- */
  function gitPush(state, toks) {
    if (!requireRepo(state) || !inRepo(state)) return requireRepo(state) ? outsideRepoDir(state) : notInRepo();
    const g = state.git;
    const branch = g.branch;

    if (branch === "main") {
      return { lines: [L("Tu es sur main.", "t-warn"),
        tip("On ne pousse pas directement sur main ! Crée ta branche : git switch -c " + state.perso.branche)] };
    }

    // push REFUSÉ : le distant contient des commits que tu n'as pas (chapitre bonus)
    if (g.behind > 0) {
      state.flags.pushRejectedSeen = true;
      return { lines: [
        L("To https://github.com/equipe-demo/site-web.git", "t-dim"),
        L(` ! [rejected]        ${branch} -> ${branch} (fetch first)`, "t-err"),
        L("error: impossible de pousser des références vers le dépôt distant", "t-err"),
        L("hint: Updates were rejected because the remote contains work that you do", "t-dim"),
        L("hint: not have locally. Intègre d'abord les changements distants", "t-dim"),
        L("hint: (par ex. « git pull ») avant de pousser à nouveau.", "t-dim"),
        tip(state.perso.autreNom + " a poussé avant toi sur la même branche. Récupère son travail d'abord : git pull"),
      ] };
    }

    if (g.unpushed === 0 && g.pushedBranches.includes(branch)) {
      return { lines: [L("Everything up-to-date", "t-dim")] };
    }
    if (g.unpushed === 0) {
      return { lines: [L("Aucun commit à pousser.", "t-warn"),
        tip("Fais d'abord un commit : git add " + state.perso.page + '  puis  git commit -m "…"')] };
    }

    const hasUpstream = toks.includes("-u") || toks.includes("--set-upstream") || g.upstreams[branch];

    if (!hasUpstream) {
      // erreur classique de git : pas d'upstream défini
      return { lines: [
        L(`fatal: The current branch ${branch} has no upstream branch.`, "t-err"),
        L("To push the current branch and set the remote as upstream, use", "t-dim"),
        L(`    git push --set-upstream origin ${branch}`, "t-info"),
        tip(`Première fois qu'on pousse cette branche : ajoute « -u origin ${branch} » pour la relier à GitHub.`),
      ] };
    }

    const wasNew = !g.pushedBranches.includes(branch);
    if (wasNew) g.pushedBranches.push(branch);
    g.upstreams[branch] = true;
    g.unpushed = 0;

    // fin du chapitre bonus : on pousse le résultat de la fusion
    if (state.flags.conflictPulled && !state.flags.conflictPushed) {
      state.flags.conflictPushed = true;
      return { lines: [
        L("Énumération des objets : 6, fait.", "t-dim"),
        L("To https://github.com/equipe-demo/site-web.git", "t-dim"),
        L(`   a17b8e0..${randHash()}  ${branch} -> ${branch}`, "t-ok"),
        tip("Ton travail fusionné est sur GitHub. Conflit géré comme un·e pro ! 🎉"),
      ] };
    }

    // re-push d'une branche déjà reliée à GitHub
    if (!wasNew) {
      return { lines: [
        L("To https://github.com/equipe-demo/site-web.git", "t-dim"),
        L(`   a17b8e0..${randHash()}  ${branch} -> ${branch}`, "t-ok"),
      ] };
    }

    return { lines: [
      L("Énumération des objets : 4, fait.", "t-dim"),
      L("Écriture des objets : 100% (3/3), 412 octets, fait.", "t-dim"),
      L(`To https://github.com/equipe-demo/site-web.git`, "t-dim"),
      L(` * [new branch]      ${branch} -> ${branch}`, "t-ok"),
      L(`branche '${branch}' configurée pour suivre 'origin/${branch}'.`, "t-dim"),
      tip("Ta branche est sur GitHub ! 👉 Regarde le panneau GitHub à droite : tu peux ouvrir une Pull Request."),
    ] };
  }

  /* --------------------------- git remote --------------------------- */
  function gitRemote(state, toks) {
    if (!requireRepo(state)) return notInRepo();
    if (toks.includes("-v")) {
      return { lines: [
        L("origin\thttps://github.com/equipe-demo/site-web.git (fetch)"),
        L("origin\thttps://github.com/equipe-demo/site-web.git (push)"),
      ] };
    }
    return { lines: [L("origin")] };
  }

  /* --------------------------- git diff --------------------------- */
  function gitDiff(state) {
    if (!requireRepo(state)) return notInRepo();
    const s = computeStatus(state);
    if (s.untracked.length) {
      return { lines: [L("(les fichiers non suivis n'apparaissent pas dans git diff)", "t-dim"),
        tip("Pour qu'un nouveau fichier soit pris en compte : git add " + s.untracked[0])] };
    }
    return { lines: [L("(aucune différence)", "t-dim")] };
  }

  /* --------------------------- helpers d'erreur --------------------------- */
  function requireRepo(state) { return !!state.git.repoRoot; }

  function notInRepo() {
    return { lines: [L("fatal : ce n'est pas un dépôt git (ni un de ses dossiers parents)", "t-err"),
      tip("Tu dois d'abord cloner le projet : git clone https://github.com/equipe-demo/site-web.git")] };
  }

  function outsideRepoDir(state) {
    return { lines: [L("fatal : ce n'est pas un dépôt git", "t-err"),
      tip("Le dépôt est cloné, mais tu n'es pas dedans. Entre dans le dossier : cd site-web")] };
  }

})();
