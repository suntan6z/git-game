/* ===================================================================
   levels.js — Les niveaux du jeu « Apprends Git »
   Chaque niveau est personnalisé selon le nom du joueur (s.perso).

   Champs :
   - titre      : nom court (affiché dans le HUD)
   - objectif(s): la mission, en une phrase (HTML simple autorisé)
   - pourquoi(s): l'explication "pourquoi on fait ça"
   - intro(s)   : lignes affichées dans le terminal au début du niveau
   - indices(s) : indices progressifs (le dernier mène à la solution)
   - solution(s): la commande qui résout le niveau
   - valider(s) : renvoie true quand l'objectif est atteint
   - onEnter(s) : (optionnel) prépare le scénario du niveau
   - points     : points de base
   - editor/github : drapeaux d'interface
   =================================================================== */
(function () {
  "use strict";

  const li = (text, cls) => ({ text, cls: cls || "" });
  const dim = (t) => li(t, "t-dim");
  const info = (t) => li(t, "t-info");
  const say = (t) => li("💬 " + t, "t-info"); // le guide s'adresse au joueur

  Jeu.Levels = [

    /* ---------------- Niveau 0 : Le terminal ---------------- */
    {
      titre: "Le terminal",
      points: 100,
      objectif: () => "Place-toi dans le dossier de travail <code>projets</code>.",
      pourquoi: () => "Le <b>terminal</b> est la fenêtre par laquelle on parle à Git. " +
        "Trois commandes pour s'orienter : <b>pwd</b> (où suis-je ?), <b>ls</b> (qu'y a-t-il ici ?), " +
        "<b>cd</b> (se déplacer).",
      intro: () => [
        say("Bienvenue ! Avant de toucher à Git, apprends à te déplacer dans le terminal."),
        dim("• pwd            → affiche le dossier où tu te trouves"),
        dim("• ls             → liste ce qu'il contient"),
        dim("• cd <dossier>   → entre dans un dossier   (cd ..  pour remonter)"),
        info("Mission : entre dans le dossier « projets »."),
      ],
      indices: () => [
        "Commence par « ls » pour voir les dossiers disponibles.",
        "« pwd » te dit où tu te trouves actuellement.",
        "Entre dans un dossier avec : cd nom-du-dossier",
      ],
      solution: () => "cd projets",
      valider: (s) => s.cwd[s.cwd.length - 1] === "projets",
    },

    /* ---------------- Niveau 1 : Se présenter à Git ---------------- */
    {
      titre: "Se présenter à Git",
      points: 100,
      topic: "config",
      quiz: {
        question: "À quelle fréquence dois-tu configurer ton nom et ton e-mail Git ?",
        options: ["Avant chaque commit", "Une seule fois sur ta machine (--global)", "À chaque nouveau projet"],
        correct: 1,
        explication: "Avec l'option --global, tu ne le fais qu'une seule fois : Git s'en souvient pour tous tes projets.",
      },
      objectif: () => "Configure ton <b>nom</b> et ton <b>e-mail</b> Git.",
      pourquoi: () => "Chaque enregistrement (commit) est <b>signé</b>. Git doit donc savoir " +
        "qui tu es, une bonne fois pour toutes (option <code>--global</code>).",
      intro: (s) => [
        say("Tout bon artisan signe son œuvre. Présente-toi à Git !"),
        dim("On vérifie d'abord que Git est installé : git --version"),
        dim("Puis on renseigne son identité avec « git config »."),
        info(`Mission : règle ton nom (${s.perso.nom}) ET ton e-mail.`),
      ],
      indices: (s) => [
        `Ton nom : git config --global user.name "${s.perso.nom}"`,
        `Ton e-mail : git config --global user.email "${s.perso.email}"`,
        "Il faut configurer les DEUX : le nom et l'e-mail.",
      ],
      solution: (s) =>
        `git config --global user.name "${s.perso.nom}"  +  git config --global user.email "${s.perso.email}"`,
      valider: (s) => s.git.configured,
    },

    /* ---------------- Niveau 2 : Cloner le dépôt ---------------- */
    {
      titre: "Cloner le dépôt",
      points: 120,
      topic: "clone",
      objectif: () => "Clone le projet depuis GitHub, puis <b>entre</b> dans son dossier.",
      pourquoi: () => "<b>Cloner</b>, c'est télécharger une copie complète du dépôt GitHub sur ta " +
        "machine — avec tout son historique. C'est le point de départ de toute collaboration.",
      intro: () => [
        say("Le trésor est sur GitHub. Rapatrie-le sur ta machine !"),
        dim("Sur GitHub, le bouton vert « Code » donne l'URL du dépôt."),
        info("Mission : git clone <url> … puis  cd site-web"),
      ],
      indices: () => [
        "On copie un dépôt distant avec : git clone <url>",
        "L'URL est : https://github.com/equipe-demo/site-web.git",
        "Après le clonage, entre dans le dossier créé : cd site-web",
      ],
      solution: () =>
        "git clone https://github.com/equipe-demo/site-web.git   puis   cd site-web",
      valider: (s) => !!s.git.repoRoot && Jeu.inRepo(s),
    },

    /* ---------------- Niveau 3 : Explorer & status ---------------- */
    {
      titre: "Explorer le projet",
      points: 100,
      topic: "travail",
      objectif: () => "Inspecte le projet et vérifie l'état du dépôt avec <code>git status</code>.",
      pourquoi: () => "<code>git status</code> est ta <b>boussole</b> : à utiliser sans arrêt pour " +
        "savoir sur quelle branche tu es et quels fichiers ont changé.",
      intro: () => [
        say("Avant d'agir, observe ton environnement."),
        dim("• ls            → les fichiers du projet (index.html, liens.html, …)"),
        dim("• cat README.md → lit les consignes de l'équipe"),
        info("Mission : lance « git status » pour voir l'état du dépôt."),
      ],
      indices: () => [
        "« ls » liste les fichiers du projet.",
        "« cat README.md » affiche les règles de collaboration de l'équipe.",
        "La commande clé du niveau : git status",
      ],
      solution: () => "git status",
      valider: (s) => s.flags.statusSeen,
    },

    /* ---------------- Niveau 4 : Créer ta branche ---------------- */
    {
      titre: "Créer ta branche",
      points: 130,
      topic: "travail",
      quiz: {
        question: "À quoi sert une branche ?",
        options: ["À travailler à l'écart, sans gêner main ni les autres", "À supprimer des fichiers", "À rendre Git plus rapide"],
        correct: 0,
        explication: "Une branche isole ton travail : tu bricoles tranquillement, puis tu fusionnes proprement plus tard.",
      },
      objectif: (s) => `Crée ta branche de travail et bascule dessus (ex. <code>${s.perso.branche}</code>).`,
      pourquoi: () => "On ne travaille <b>jamais</b> directement sur <code>main</code> ! Une " +
        "<b>branche</b> est ton bac à sable : tu y bricoles sans gêner les autres, et tu " +
        "fusionneras plus tard, proprement.",
      intro: (s) => [
        say("Crée ta propre voie, à l'écart du chemin principal (main)."),
        dim("« git switch -c <nom> » crée une branche ET bascule dessus d'un coup."),
        info(`Mission : crée et rejoins ta branche (suggestion : ${s.perso.branche}).`),
      ],
      indices: (s) => [
        "Une branche isole ton travail du reste de l'équipe.",
        "Crée + bascule en une commande : git switch -c <nom-de-branche>",
        `Nom conseillé (lisible par l'équipe) : ${s.perso.branche}`,
      ],
      solution: (s) => `git switch -c ${s.perso.branche}`,
      valider: (s) => s.git.branch !== "main" && s.git.branches.length > 1,
    },

    /* ---------------- Niveau 5 : Créer ta page ---------------- */
    {
      titre: "Créer ta page",
      points: 150,
      topic: "travail",
      editor: true,
      objectif: (s) => `Crée la page <code>${s.perso.page}</code> avec une vraie structure Bootstrap.`,
      pourquoi: () => "Chacun sa page : c'est la règle qui évite les conflits. Ta page utilise " +
        "<b>Bootstrap 5</b> (comme tout le site) avec une barre de navigation, un en-tête et un pied de page.",
      intro: (s) => [
        say("Place à la création ! Voici enfin du concret."),
        dim(`Ouvre l'éditeur intégré avec : edit ${s.perso.page}`),
        dim("Le bouton « Insérer un squelette Bootstrap » te donne une base prête à compléter."),
        info("Ta page doit contenir : <!doctype html>, le lien Bootstrap, une <nav> avec « active », un <footer>."),
      ],
      indices: (s) => [
        `Ouvre l'éditeur : edit ${s.perso.page}`,
        "Clique « ⚡ Insérer un squelette Bootstrap de départ » pour ne pas partir de zéro.",
        "Vérifie que la classe « active » est bien sur le lien de TA page dans le menu.",
        "Quand c'est bon, clique « 💾 Enregistrer le fichier ».",
      ],
      solution: (s) => `edit ${s.perso.page}   (puis insère le squelette et enregistre)`,
      valider: (s) => s.flags.pageValid,
    },

    /* ---------------- Niveau 6 : git add ---------------- */
    {
      titre: "Indexer (git add)",
      points: 110,
      topic: "travail",
      objectif: (s) => `Ajoute ta page à la zone d'index : <code>git add ${s.perso.page}</code>.`,
      pourquoi: () => "Entre tes fichiers et l'historique, il y a une étape : la <b>zone d'index " +
        "(staging)</b>. <code>git add</code> sert à choisir précisément ce qui ira dans le prochain commit.",
      intro: (s) => [
        say("Ton fichier existe, mais Git ne le suit pas encore."),
        dim("« git status » : ta page apparaît en ROUGE (non suivie)."),
        info(`Mission : indexe-la avec  git add ${s.perso.page}`),
      ],
      indices: (s) => [
        "Lance « git status » : ta page est listée comme « non suivie ».",
        "On l'ajoute à l'index avec : git add <fichier>",
        `Tape : git add ${s.perso.page}   (ou « git add . » pour tout indexer)`,
      ],
      solution: (s) => `git add ${s.perso.page}`,
      valider: (s) => s.git.staged.includes(s.perso.page),
    },

    /* ---------------- Niveau 7 : git commit ---------------- */
    {
      titre: "Enregistrer (commit)",
      points: 130,
      topic: "travail",
      quiz: {
        question: "Où se trouve ton commit juste après « git commit » ?",
        options: ["Sur GitHub, visible par l'équipe", "Seulement sur ta machine", "Dans la Pull Request"],
        correct: 1,
        explication: "Un commit est local. Il faut « git push » pour l'envoyer sur GitHub.",
      },
      objectif: () => "Enregistre ton travail avec un <b>commit</b> au message clair.",
      pourquoi: () => "Un <b>commit</b> est un point de sauvegarde daté et signé dans l'historique. " +
        "Son <b>message</b> explique ce que tu as fait — sois précis, ton équipe le lira.",
      intro: (s) => [
        say("Grave ton travail dans l'histoire du projet !"),
        dim('On enregistre avec : git commit -m "message clair"'),
        info(`Mission : commit ta page avec un message (ex. « Ajout de la page ${s.perso.titrePage.toLowerCase()} »).`),
      ],
      indices: (s) => [
        'La commande : git commit -m "ton message"',
        "Le message décrit l'action (ex. « Ajout de la page contact »).",
        'N\'oublie pas les guillemets autour du message !',
      ],
      solution: (s) => `git commit -m "Ajout de la page ${s.perso.titrePage.toLowerCase()}"`,
      valider: (s) => s.flags.committedByPlayer && s.git.staged.length === 0,
    },

    /* ---------------- Niveau 8 : Rester à jour (git pull) ---------------- */
    {
      titre: "Rester à jour (pull)",
      points: 140,
      topic: "partage",
      onEnter: (s) => { s.git.behind = 1; s.remote.teammatePushPending = true; },
      objectif: (s) =>
        `Récupère les nouveautés de l'équipe (la page de ${s.perso.autreNom}) avant de pousser.`,
      pourquoi: () => "Avant de publier, on se <b>synchronise</b> avec <code>main</code> : on récupère " +
        "le travail des autres avec <code>git pull</code>. C'est ce qui évite les mauvaises surprises et les conflits.",
      intro: (s) => [
        say(`Pendant que tu travaillais, ${s.perso.autreNom} a poussé sa page sur main !`),
        dim("Les mises à jour de l'équipe vivent sur la branche main."),
        dim("Étapes : git switch main  →  git pull  →  git switch (ta branche)"),
        info("Mission : récupère main à jour, puis reviens sur ta branche."),
      ],
      indices: (s) => [
        "Les nouveautés sont sur main : reviens d'abord dessus → git switch main",
        "Récupère-les depuis GitHub → git pull",
        `Puis retourne travailler sur ta branche → git switch ${s.git.branch !== "main" ? s.git.branch : s.perso.branche}`,
      ],
      solution: (s) => `git switch main  →  git pull  →  git switch ${s.perso.branche}`,
      valider: (s) => s.remote.teammatePulled && s.git.branch !== "main",
    },

    /* ---------------- Niveau 9 : Pousser (git push) ---------------- */
    {
      titre: "Publier (push)",
      points: 130,
      topic: "partage",
      github: true,
      quiz: {
        question: "Que fait « git push » ?",
        options: ["Il télécharge le travail des autres", "Il envoie tes commits locaux sur GitHub", "Il crée une nouvelle branche"],
        correct: 1,
        explication: "push = pousser tes commits vers GitHub. Pour récupérer ceux des autres, c'est « git pull ».",
      },
      objectif: () => "Publie ta branche sur GitHub avec <code>git push</code>.",
      pourquoi: () => "Tes commits sont pour l'instant <b>seulement sur ta machine</b>. " +
        "<code>git push</code> les envoie sur GitHub pour que l'équipe puisse les voir et les relire.",
      intro: (s) => [
        say("Il est temps de partager ton travail avec le monde (enfin, avec l'équipe) !"),
        dim("Première publication d'une branche : on la relie à GitHub avec « -u »."),
        info(`Mission : git push -u origin ${s.git.branch !== "main" ? s.git.branch : s.perso.branche}`),
      ],
      indices: (s) => [
        "Pour une nouvelle branche, Git veut savoir où la pousser.",
        `Relie-la et pousse en une fois : git push -u origin ${s.git.branch !== "main" ? s.git.branch : s.perso.branche}`,
        "Le « -u » mémorise le lien : les prochaines fois, « git push » suffira.",
      ],
      solution: (s) => `git push -u origin ${s.git.branch !== "main" ? s.git.branch : s.perso.branche}`,
      valider: (s) => s.git.pushedBranches.some((b) => b !== "main"),
    },

    /* ---------------- Niveau 10 : Pull Request ---------------- */
    {
      titre: "Pull Request",
      points: 150,
      topic: "github",
      github: true,
      objectif: () => "Ouvre une <b>Pull Request</b> et demande la relecture à Sam.",
      pourquoi: () => "Une <b>Pull Request (PR)</b> propose de fusionner ta branche dans " +
        "<code>main</code>. Elle permet à l'équipe de <b>relire</b> ton code avant de l'intégrer. " +
        "C'est le cœur de la collaboration sur GitHub.",
      intro: () => [
        say("Ne fusionne jamais sans relecture ! Ouvre une Pull Request."),
        dim("Tout se passe dans le panneau « 🐙 GitHub » à droite (pas dans le terminal)."),
        info("Mission : clique « Comparer & ouvrir une Pull Request », remplis-la, demande la relecture à Sam."),
      ],
      indices: () => [
        "Regarde le panneau GitHub à droite : ta branche poussée y apparaît.",
        "Clique « Comparer & ouvrir une Pull Request ».",
        "Donne un titre, une description, et coche « Demander la relecture à Sam ».",
        "Valide avec « Créer la Pull Request ».",
      ],
      solution: () => "Panneau GitHub → Comparer & ouvrir une Pull Request → Créer",
      valider: (s) => !!s.remote.pr,
    },

    /* ---------------- Niveau 11 : Finale (fusion) ---------------- */
    {
      titre: "Fusion finale",
      points: 160,
      topic: "github",
      github: true,
      objectif: () => "Fais <b>fusionner</b> ta PR, puis mets ton <code>main</code> local à jour.",
      pourquoi: () => "Une fois la PR relue et approuvée, on la <b>fusionne</b> dans <code>main</code>. " +
        "Chaque membre récupère ensuite la version finale avec <code>git pull</code>. La boucle est bouclée !",
      intro: () => [
        say("Dernière épreuve ! Ta page va rejoindre le projet officiel."),
        dim("Dans le panneau GitHub : « Approuver & fusionner » (Sam valide ta PR)."),
        dim("Puis, en local : git switch main  →  git pull"),
        info("Mission : fusionne la PR et récupère main à jour."),
      ],
      indices: () => [
        "Dans le panneau GitHub, clique « ✔ Approuver & fusionner ».",
        "Reviens ensuite sur main : git switch main",
        "Récupère la version fusionnée : git pull",
      ],
      solution: () => "Panneau GitHub : Approuver & fusionner  →  git switch main  →  git pull",
      valider: (s) => s.flags.mergedPulled,
    },

    /* ============================================================
       CHAPITRE BONUS — Le conflit de fusion (la vraie galère !)
       ============================================================ */

    /* ---------------- Bonus 1 (niveau 12) : le push refusé ---------------- */
    {
      titre: "Push refusé",
      points: 150,
      topic: "conflit",
      bonus: true,
      quiz: {
        question: "Pourquoi Git a-t-il refusé ton push (« rejected, fetch first ») ?",
        options: ["Ton message de commit est trop court", "Quelqu'un a poussé avant toi : GitHub a du travail que tu n'as pas encore", "Tu n'es pas connecté à internet"],
        correct: 1,
        explication: "Le dépôt distant contient des commits que tu n'as pas. Fais « git pull » pour les intégrer, puis pousse.",
      },
      onEnter: (s) => Jeu.setupConflictScenario(s),
      objectif: () => "Pousse ton travail sur la page de liens… et comprends pourquoi Git te refuse, puis récupère le travail de l'équipe.",
      pourquoi: (s) => `Vous êtes <b>plusieurs</b> à modifier le même fichier partagé <code>liens.html</code> ` +
        `(sur la branche d'équipe <code>equipe/liens</code>). ${s.perso.autreNom} a poussé <b>avant toi</b>. ` +
        `Git refuse alors ton <code>push</code> : il faut d'abord <b>récupérer</b> son travail avec <code>git pull</code>.`,
      intro: (s) => [
        say(`La page de liens (liens.html), c'est le fichier que TOUTE l'équipe modifie. Pile la situation qui crée des conflits !`),
        dim(`Tu as déjà commité ton lien de ton côté. Mais ${s.perso.autreNom} a poussé le sien avant toi.`),
        info("Mission : essaie « git push » (il sera refusé), puis fais « git pull » pour récupérer son travail."),
      ],
      indices: (s) => [
        "Commence par essayer : git push",
        `Git refuse : « rejected … fetch first ». Normal, ${s.perso.autreNom} a poussé avant toi.`,
        "Récupère son travail avec : git pull  →  Git va tenter de fusionner les deux versions.",
      ],
      solution: () => "git push   (refusé)   →   git pull   (déclenche la fusion)",
      valider: (s) => s.flags.conflictPulled,
    },

    /* ---------------- Bonus 2 (niveau 13) : résoudre le conflit ---------------- */
    {
      titre: "Résoudre le conflit",
      points: 180,
      topic: "conflit",
      bonus: true,
      editor: true,
      objectif: () => "Ouvre <code>liens.html</code> et résous le conflit en retirant les marqueurs.",
      pourquoi: () => "Git a inséré des <b>marqueurs de conflit</b> là où vos deux versions divergent :<br>" +
        "<code>&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</code> = ta version · <code>=======</code> = séparateur · " +
        "<code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code> = la version de l'autre. À toi de choisir quoi garder, " +
        "puis de <b>supprimer ces lignes de marqueurs</b>.",
      intro: () => [
        say("Pas de panique : un conflit, ça se règle à la main, tranquillement."),
        dim("Ouvre le fichier : edit liens.html"),
        dim("Tu verras  <<<<<<<  =======  >>>>>>>  : ce sont les repères posés par Git."),
        info("Mission : garde les DEUX liens (c'est une liste, autant tout garder !) et SUPPRIME les 3 lignes de marqueurs."),
      ],
      indices: () => [
        "Ouvre l'éditeur : edit liens.html",
        "Garde les lignes des liens que tu veux (idéalement les deux).",
        "Supprime les 3 lignes de marqueurs : <<<<<<<, ======= et >>>>>>>.",
        "Enregistre avec 💾.",
      ],
      solution: () => "edit liens.html → retire <<<<<<<, ======= et >>>>>>> → 💾",
      valider: (s) => s.flags.conflictResolved,
    },

    /* ---------------- Bonus 3 (niveau 14) : finaliser la fusion ---------------- */
    {
      titre: "Finaliser la fusion",
      points: 200,
      topic: "conflit",
      bonus: true,
      objectif: () => "Termine la fusion : <code>git add</code>, <code>git commit</code>, puis <code>git push</code>.",
      pourquoi: () => "Après avoir résolu un conflit, on <b>marque la résolution</b> avec <code>git add</code>, " +
        "on enregistre un <b>commit de fusion</b> (le message par défaut suffit), puis on <b>pousse</b>. " +
        "Cette fois le push passe : ton dépôt local contient déjà le travail de l'équipe.",
      intro: () => [
        say("Plus qu'à officialiser la réconciliation des deux versions !"),
        dim("git add liens.html   → marque le conflit comme résolu"),
        dim('git commit           → enregistre la fusion (ou : git commit -m "Fusion des liens")'),
        info("Mission : git add liens.html → git commit → git push"),
      ],
      indices: () => [
        "Marque le fichier résolu : git add liens.html",
        "Enregistre la fusion : git commit   (le message par défaut suffit pour une fusion)",
        "Pousse le résultat : git push   (il passe, maintenant que tu as le travail de l'équipe)",
      ],
      solution: () => "git add liens.html  →  git commit  →  git push",
      valider: (s) => s.flags.conflictPushed,
    },

  ];

})();
