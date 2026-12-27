/* ===================================================================
   game.js — Le chef d'orchestre
   Interface (terminal, panneaux, modales), score, étoiles,
   sauvegarde locale et enchaînement des 12 niveaux.
   =================================================================== */
(function () {
  "use strict";

  const SAVE_KEY = "apprends-git-v1";
  const $ = (sel) => document.querySelector(sel);

  // ----- état du contrôleur -----
  const G = {
    state: null,        // l'état du jeu (modèle, voir engine.js)
    levelIndex: 0,
    score: 0,
    stars: {},          // { levelIndex: nbEtoiles }
    hintsThisLevel: 0,
    mistakesThisLevel: 0,
    totalMistakes: 0,
    hintCursor: 0,
    history: [],        // historique des commandes (flèches haut/bas)
    histPos: -1,
    finished: false,
    mainDone: false,      // quête principale terminée (le bonus reste accessible)
    transitioning: false, // évite de valider un niveau plusieurs fois pendant la transition
    quizzesDone: {},      // { levelIndex: true } quiz déjà répondus
    sandbox: false,       // mode bac à sable : aucune validation, aucun score enregistré
    pendingQuizContinue: null, // callback déclenché par le bouton « Continuer » du quiz
  };

  // commandes "d'affichage" : ne comptent jamais comme une erreur
  const SAFE_CMDS = new Set([
    "ls", "cat", "pwd", "help", "clear",
    "git status", "git log", "git diff", "git branch", "git remote",
  ]);

  /* ================================================================
     DÉMARRAGE
     ================================================================ */
  function init() {
    bindGlobalUI();
    // proposer de reprendre s'il existe une sauvegarde
    if (loadSave(true)) {
      $("#resume-row").classList.remove("hidden");
    }
    // saisie du nom du joueur
    $("#setup-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nom = $("#setup-name").value.trim();
      if (!nom) { $("#setup-name").focus(); return; }
      startGame(nom);
    });
    $("#btn-resume").addEventListener("click", () => { if (loadSave(false)) resumeGame(); });
    $("#menu-resume").addEventListener("click", () => {
      closeModal("#modal-menu");
      // depuis le bac à sable, « Reprendre » revient à la partie sauvegardée
      if (G.sandbox) { G.sandbox = false; if (loadSave(false)) resumeGame(); }
    });
  }

  function startGame(nom) {
    G.state = Jeu.createState(nom);
    G.levelIndex = 0;
    G.score = 0;
    G.stars = {};
    G.totalMistakes = 0;
    G.finished = false;
    G.quizzesDone = {};
    G.sandbox = false;
    G.history = [];
    clearTerminal();
    closeModal("#modal-setup");
    printLines([
      { text: `Bienvenue ${G.state.perso.nom} !`, cls: "t-ok" },
      { text: "Tu vas apprendre à collaborer sur un projet de site web d'équipe.", cls: "t-dim" },
      { text: "Tape « help » à tout moment pour voir les commandes. Bon apprentissage ! 🚀", cls: "t-dim" },
      { text: "" },
    ]);
    beginLevel(0);
    focusInput();
  }

  function resumeGame() {
    closeModal("#modal-setup");
    clearTerminal();
    printLines([
      { text: `Reprise de ta partie, ${G.state.perso.nom} ! 🔁`, cls: "t-ok" },
      { text: "" },
    ]);
    beginLevel(G.levelIndex, true);
    focusInput();
  }

  /* ================================================================
     NIVEAUX
     ================================================================ */
  function currentLevel() { return Jeu.Levels[G.levelIndex]; }

  function beginLevel(i, resuming) {
    G.levelIndex = i;
    G.transitioning = false;
    G.hintsThisLevel = 0;
    G.mistakesThisLevel = 0;
    G.hintCursor = 0;
    const lvl = currentLevel();
    if (lvl.onEnter && !resuming) lvl.onEnter(G.state);

    // briefing dans le terminal
    if (lvl.intro) {
      printLines(lvl.intro(G.state));
      printLines([{ text: "" }]);
    }
    renderQuest();
    renderHUD();
    renderPanels();
    save();
    // si déjà validé (cas limite après reprise), on enchaîne
    if (lvl.valider(G.state)) completeLevel();
  }

  function completeLevel() {
    if (G.transitioning) return;     // déjà en train de passer au niveau suivant
    G.transitioning = true;
    const lvl = currentLevel();
    // étoiles : basées sur les indices utilisés (l'erreur fait partie de l'apprentissage !)
    let stars = 3;
    if (G.hintsThisLevel >= 2) stars = 1;
    else if (G.hintsThisLevel === 1) stars = 2;
    G.stars[G.levelIndex] = Math.max(stars, G.stars[G.levelIndex] || 0);

    const bonus = stars === 3 ? 50 : stars === 2 ? 25 : 0;
    const gained = lvl.points + bonus;
    G.score += gained;

    showToast(`✅ Niveau réussi ! +${gained} pts  ${"⭐".repeat(stars)}`);
    renderHUD();
    save();

    // après une courte pause : quiz de compréhension (si présent) puis niveau suivant
    setTimeout(() => {
      const lv = currentLevel();
      if (lv.quiz && !G.quizzesDone[G.levelIndex]) {
        showQuiz(lv.quiz, advanceLevel);   // « Continuer » déclenchera advanceLevel
      } else {
        advanceLevel();
      }
    }, 1400);
  }

  // enchaîne vers le niveau suivant (ou la fin)
  function advanceLevel() {
    const LM = lastMainIndex();
    if (G.levelIndex >= Jeu.Levels.length - 1) {
      winGame();                 // tout est terminé, bonus inclus
    } else if (G.levelIndex === LM) {
      mainQuestComplete();       // fin de la quête principale → on propose le bonus
    } else {
      printLines([{ text: "──────────────────────────────────────────", cls: "t-dim" }]);
      beginLevel(G.levelIndex + 1);
      focusInput();
    }
  }

  /* ================================================================
     QUIZ DE COMPRÉHENSION (« Le sais-tu ? ») — non-bloquant
     ================================================================ */
  function showQuiz(quiz, onContinue) {
    $("#quiz-question").textContent = quiz.question;
    const opts = $("#quiz-options");
    const explain = $("#quiz-explain");
    const cont = $("#quiz-continue");
    opts.innerHTML = "";
    explain.textContent = "";
    explain.className = "quiz-explain";
    cont.disabled = true;              // on répond avant de continuer
    let answered = false;

    quiz.options.forEach((texte, i) => {
      const b = document.createElement("button");
      b.className = "quiz-option";
      b.type = "button";
      b.textContent = texte;
      b.addEventListener("click", () => {
        if (answered) return;
        answered = true;
        const bon = i === quiz.correct;
        opts.querySelectorAll(".quiz-option").forEach((el, j) => {
          el.disabled = true;
          if (j === quiz.correct) el.classList.add("correct");
          else if (j === i) el.classList.add("wrong");
        });
        if (bon) {
          G.score += 15;
          renderHUD();
          explain.className = "quiz-explain ok";
          explain.textContent = "🧠 Bravo ! +15 points. " + quiz.explication;
        } else {
          explain.className = "quiz-explain";
          explain.textContent = "Pas tout à fait — " + quiz.explication;
        }
        G.quizzesDone[G.levelIndex] = true;
        save();
        cont.disabled = false;
      });
      opts.appendChild(b);
    });

    G.pendingQuizContinue = onContinue;
    openModal("#modal-quiz");
  }

  // index du dernier niveau de la quête principale (avant les niveaux bonus)
  function lastMainIndex() {
    return Jeu.Levels.reduce((m, l, i) => (l.bonus ? m : i), 0);
  }

  function statsHtml() {
    const gotStars = Object.values(G.stars).reduce((a, b) => a + b, 0);
    const maxStars = Jeu.Levels.length * 3;
    return `
      <div class="vstat"><span class="vnum">${G.score}</span><span class="vlabel">points</span></div>
      <div class="vstat"><span class="vnum">${gotStars}/${maxStars}</span><span class="vlabel">étoiles</span></div>
      <div class="vstat"><span class="vnum">${G.totalMistakes}</span><span class="vlabel">erreurs corrigées 💪</span></div>`;
  }

  // Quête principale terminée : on félicite ET on propose le chapitre bonus
  function mainQuestComplete() {
    G.mainDone = true;
    save();
    $("#victory-title").textContent = "Mission principale accomplie !";
    $("#victory-text").innerHTML =
      `Bravo <b>${escapeHtml(G.state.perso.nom)}</b> ! Ta page <code>${escapeHtml(G.state.perso.page)}</code> ` +
      `fait maintenant partie du <b>site web d'équipe</b>. 🎉<br>` +
      `Tu maîtrises le cycle complet : clone → branche → commit → pull → push → Pull Request.`;
    $("#victory-stats").innerHTML = statsHtml();
    $("#victory-bonus").classList.remove("hidden");
    openModal("#modal-victory");
  }

  function winGame() {
    G.finished = true;
    save();
    $("#victory-bonus").classList.add("hidden");
    $("#victory-title").textContent = "Mission accomplie !";
    const conflitOk = G.state.flags && G.state.flags.conflictPushed;
    $("#victory-text").innerHTML =
      `Bravo <b>${escapeHtml(G.state.perso.nom)}</b> ! Ta page <code>${escapeHtml(G.state.perso.page)}</code> ` +
      `fait maintenant partie du <b>site web d'équipe</b>. 🎉<br>` +
      (conflitOk
        ? `Tu maîtrises tout le flux de collaboration — <b>et même la résolution d'un conflit de fusion</b> ! 💪`
        : `Tu maîtrises le cycle complet : clone → branche → commit → pull → push → Pull Request.`);
    $("#victory-stats").innerHTML = statsHtml();
    openModal("#modal-victory");
  }

  /* ================================================================
     TERMINAL
     ================================================================ */
  function termOutput() { return $("#term-output"); }

  function clearTerminal() { termOutput().innerHTML = ""; }

  function printLines(lines) {
    const out = termOutput();
    (lines || []).forEach((l) => {
      const div = document.createElement("div");
      div.className = "term-line " + (l.cls || "");
      div.textContent = l.text;
      out.appendChild(div);
    });
    scrollTerminal();
  }

  function echoCommand(text) {
    const out = termOutput();
    const div = document.createElement("div");
    div.className = "term-line";
    const p = document.createElement("span");
    p.className = "t-prompt";
    p.textContent = Jeu.promptString(G.state) + " ";
    const c = document.createElement("span");
    c.className = "t-cmd";
    c.textContent = text;
    div.appendChild(p); div.appendChild(c);
    out.appendChild(div);
    scrollTerminal();
  }

  function scrollTerminal() {
    const t = $("#terminal");
    t.scrollTop = t.scrollHeight;
  }

  function focusInput() { const i = $("#term-input"); if (i) i.focus(); }

  function handleCommand(raw) {
    const input = raw.trim();
    if (!input) return;
    echoCommand(input);
    G.history.push(input);
    G.histPos = G.history.length;

    const res = Jeu.exec(G.state, input);

    // action spéciale ?
    if (res.action && res.action.type === "clear") { clearTerminal(); return finishTurn(input, res); }
    if (res.action && res.action.type === "openEditor") { printLines(res.lines); openEditor(res.action.file); return; }

    printLines(res.lines);
    finishTurn(input, res);
  }

  function finishTurn(input, res) {
    // comptage des erreurs (hors commandes d'affichage)
    const base = commandKey(input);
    if (!SAFE_CMDS.has(base) && res.lines && res.lines.some((l) => l.cls === "t-err")) {
      G.mistakesThisLevel++;
      G.totalMistakes++;
    }
    renderPanels();
    renderHUD();
    if (!G.finished) checkCompletion();
    if (!G.sandbox) save();   // en bac à sable on ne touche pas à la partie sauvegardée
  }

  function commandKey(input) {
    const t = input.trim().split(/\s+/);
    if (t[0] === "git" && t[1]) return "git " + t[1];
    return t[0] || "";
  }

  function checkCompletion() {
    if (G.sandbox) return;   // aucune validation de niveau en bac à sable
    const lvl = currentLevel();
    if (lvl.valider(G.state)) completeLevel();
  }

  /* ================================================================
     RENDU : HUD
     ================================================================ */
  function renderHUD() {
    const lvl = currentLevel();
    const LM = lastMainIndex();
    const dim = document.querySelector(".hud-dim");
    if (G.sandbox) {
      $("#hud-level-num").textContent = "🧪";
      if (dim) dim.textContent = "";
      $("#hud-progress-bar").style.width = "100%";
      $("#hud-level-name").textContent = "Bac à sable";
      $("#hud-score").textContent = G.score;
      $("#hud-player").textContent = G.state ? G.state.perso.prenom : "—";
      return;
    }
    if (lvl && lvl.bonus) {
      $("#hud-level-num").textContent = "Bonus " + (G.levelIndex - LM);
      if (dim) dim.textContent = "/" + (Jeu.Levels.length - 1 - LM);
      $("#hud-progress-bar").style.width = "100%";
    } else {
      $("#hud-level-num").textContent = G.levelIndex;
      if (dim) dim.textContent = "/" + LM;
      $("#hud-progress-bar").style.width = Math.round((G.levelIndex / LM) * 100) + "%";
    }
    $("#hud-level-name").textContent = lvl ? lvl.titre : "—";
    $("#hud-score").textContent = G.score;
    $("#hud-player").textContent = G.state ? G.state.perso.prenom : "—";
  }

  /* ================================================================
     RENDU : panneau de mission
     ================================================================ */
  function renderQuest() {
    if (G.sandbox) {
      $("#quest-title").textContent = "🧪 Bac à sable";
      $("#quest-objective").innerHTML =
        "<span class='sandbox-tag'>Entraînement libre</span><br>" +
        "Essaie ce que tu veux — aucune validation, aucun score ici. Tu ne peux rien casser !";
      $("#quest-why").innerHTML =
        "<b>Astuce :</b> ouvre l'aide-mémoire 📜 si tu oublies une commande. " +
        "Pour revenir au jeu : menu ☰ → « Reprendre ».";
      return;
    }
    const lvl = currentLevel();
    const prefix = lvl.bonus ? "🔀 Bonus" : `Niveau ${G.levelIndex}`;
    $("#quest-title").textContent = `${prefix} — ${lvl.titre}`;
    $("#quest-objective").innerHTML = lvl.objectif(G.state);
    $("#quest-why").innerHTML = "<b>Pourquoi ?</b> " + lvl.pourquoi(G.state);
  }

  /* ================================================================
     RENDU : panneau "état du dépôt" + panneau GitHub
     ================================================================ */
  function renderPanels() {
    renderRepoPanel();
    renderGithubPanel();
  }

  function renderRepoPanel() {
    const box = $("#repo-state");
    const s = G.state;
    if (!s.git.repoRoot) {
      box.innerHTML = `<p class="repo-empty">Pas encore de dépôt. Clone le projet pour commencer !</p>`;
      return;
    }
    const st = Jeu.computeStatus(s);
    let html = "";
    html += row("Branche", `<span class="badge-zone zone-committed">🌿 ${escapeHtml(st.branch)}</span>`);

    // flux working → staging → commits
    html += `<div class="repo-flow">
      <div class="flow-box"><span class="fb-title">Travail</span><span class="fb-count">${st.untracked.length}</span><br>non suivis</div>
      <div class="flow-arrow">→</div>
      <div class="flow-box"><span class="fb-title">Index</span><span class="fb-count">${st.staged.length}</span><br>git add</div>
      <div class="flow-arrow">→</div>
      <div class="flow-box"><span class="fb-title">Commits</span><span class="fb-count">${st.unpushed}</span><br>à pousser</div>
    </div>`;

    if (st.untracked.length) {
      html += `<div>` + st.untracked.map((f) => `<span class="badge-zone zone-untracked">${escapeHtml(f)}</span>`).join("") + `</div>`;
    }
    if (st.staged.length) {
      html += `<div>` + st.staged.map((f) => `<span class="badge-zone zone-staged">✓ ${escapeHtml(f)}</span>`).join("") + `</div>`;
    }
    if (st.behind > 0) {
      html += `<p class="repo-line"><span class="badge-zone zone-untracked">⬇ ${st.behind} à récupérer (git pull)</span></p>`;
    }
    if (s.merge && s.merge.conflict) {
      html += `<p class="repo-line"><span class="badge-zone zone-untracked">⚠ conflit : ${escapeHtml(s.merge.file)}${s.merge.resolved ? " (résolu, à indexer)" : ""}</span></p>`;
    }

    // journal
    html += `<div class="commit-log"><b>Historique :</b>`;
    st.commits.slice(0, 4).forEach((c) => {
      html += `<div class="commit-item"><span class="commit-hash">${escapeHtml(c.hash)}</span> ${escapeHtml(c.msg)} <span class="commit-author">— ${escapeHtml(c.author)}</span></div>`;
    });
    html += `</div>`;
    box.innerHTML = html;
  }

  function row(k, v) {
    return `<div class="repo-line"><span class="repo-key">${k}</span><span class="repo-val">${v}</span></div>`;
  }

  function renderGithubPanel() {
    const s = G.state;
    const card = $("#github-card");
    const featurePushed = s.git.pushedBranches.some((b) => b !== "main");
    // afficher le panneau dès qu'on approche des niveaux GitHub
    const show = featurePushed || G.levelIndex >= 9;
    card.classList.toggle("hidden", !show);
    if (!show) return;

    const content = $("#github-content");
    const branch = s.git.branch !== "main" ? s.git.branch : s.perso.branche;

    if (!featurePushed) {
      content.innerHTML = `<p class="t-dim">Pousse ta branche (<code>git push</code>) pour pouvoir ouvrir une Pull Request.</p>`;
      return;
    }

    // branche poussée → proposer / afficher la PR
    if (!s.remote.pr) {
      content.innerHTML = `
        <div class="gh-branch-row">
          <span>🌿 <code>${escapeHtml(branch)}</code> <span class="t-dim">poussée à l'instant</span></span>
        </div>
        <button id="gh-open-pr" class="btn btn-sm gh-btn-pr">Comparer &amp; ouvrir une Pull Request</button>`;
      $("#gh-open-pr").addEventListener("click", showPrForm);
      return;
    }

    // PR existante
    const pr = s.remote.pr;
    let stateBadge = pr.etat === "merged"
      ? `<span class="gh-pr-state pr-merged">✔ Fusionnée</span>`
      : `<span class="gh-pr-state pr-review">⏳ En relecture</span>`;
    let html = `
      <div class="gh-pr-card">
        <div class="gh-pr-title">#1 ${escapeHtml(pr.titre)}</div>
        <div class="gh-pr-meta">${escapeHtml(branch)} → <b>main</b><br>
          Relecteur : ${escapeHtml(pr.reviewer)}<br>
          <i>${escapeHtml(pr.desc || "")}</i></div>
        ${stateBadge}
      </div>`;
    if (pr.etat !== "merged") {
      html += `<button id="gh-merge" class="btn btn-sm gh-btn-pr" style="margin-top:10px">✔ Approuver &amp; fusionner (Sam)</button>`;
    } else {
      html += `<p class="t-dim" style="margin-top:8px">Pense à mettre ton main à jour : <code>git switch main</code> puis <code>git pull</code>.</p>`;
    }
    content.innerHTML = html;
    if (pr.etat !== "merged") {
      $("#gh-merge").addEventListener("click", () => {
        Jeu.approveAndMerge(G.state);
        printLines([{ text: "🐙 Sam a approuvé et fusionné ta Pull Request dans main ! 🎉", cls: "t-ok" },
          { text: "💡 Récupère la version fusionnée : git switch main  puis  git pull", cls: "t-tip" }]);
        renderPanels();
        save();
      });
    }
  }

  function showPrForm() {
    const s = G.state;
    const branch = s.git.branch !== "main" ? s.git.branch : s.perso.branche;
    const content = $("#github-content");
    content.innerHTML = `
      <div class="gh-form">
        <div class="t-dim">Ouverture d'une PR : <code>${escapeHtml(branch)}</code> → <b>main</b></div>
        <label>Titre</label>
        <input id="pr-title" value="Ajout de la page ${escapeHtml(s.perso.titrePage.toLowerCase())}">
        <label>Description</label>
        <textarea id="pr-desc">Voici ma page ${escapeHtml(s.perso.page)} avec sa structure Bootstrap. Merci de relire !</textarea>
        <label class="gh-check"><input type="checkbox" id="pr-review"> Demander la relecture à <b>Sam</b></label>
        <button id="pr-create" class="btn btn-sm gh-btn-pr">Créer la Pull Request</button>
      </div>`;
    $("#pr-create").addEventListener("click", () => {
      const titre = $("#pr-title").value.trim();
      const desc = $("#pr-desc").value.trim();
      const review = $("#pr-review").checked;
      if (!titre) { flashGh("Donne un titre à ta Pull Request."); return; }
      if (!review) { flashGh("N'oublie pas de demander la relecture à Sam (coche la case)."); return; }
      s.remote.pr = { titre, desc, reviewer: "Sam", etat: "open" };
      printLines([{ text: `🐙 Pull Request #1 créée : « ${titre} » — relecteur demandé : Sam ✅`, cls: "t-ok" }]);
      renderPanels();
      renderHUD();
      if (!G.finished) checkCompletion();
      save();
    });
  }

  function flashGh(msg) {
    const c = $("#github-content");
    let f = c.querySelector(".gh-flash");
    if (!f) { f = document.createElement("p"); f.className = "gh-flash t-err"; f.style.marginTop = "8px"; c.appendChild(f); }
    f.textContent = "⚠️ " + msg;
  }

  /* ================================================================
     ÉDITEUR DE PAGE
     ================================================================ */
  let editorFile = null;
  function openEditor(file) {
    editorFile = file;
    $("#editor-filename").textContent = file;
    const isPage = file === G.state.perso.page;
    const isConflict = G.state.merge && file === G.state.merge.file;
    if (isConflict) {
      $("#editor-help").textContent =
        "Conflit de fusion : repère les marqueurs <<<<<<<, ======= et >>>>>>>. " +
        "Garde le contenu que tu veux (idéalement les deux liens) puis SUPPRIME ces 3 lignes de marqueurs.";
    } else if (isPage) {
      $("#editor-help").textContent =
        "Écris ta page. Elle doit contenir : <!doctype html>, le lien Bootstrap, une <nav> avec la classe « active », et un <footer>. Le bouton ci-dessous insère une base prête à compléter.";
    } else {
      $("#editor-help").textContent =
        "Tu édites un autre fichier. Pour réussir ce niveau, c'est bien « " + G.state.perso.page + " » qu'il faut créer.";
    }
    // le bouton « squelette » n'a pas de sens pendant une résolution de conflit
    $("#editor-fill").classList.toggle("hidden", !!isConflict);
    const existing = Jeu.readFile(G.state, file);
    $("#editor-area").value = existing || "";
    $("#editor-feedback").textContent = "";
    $("#editor-feedback").className = "editor-feedback";
    openModal("#modal-editor");
    setTimeout(() => $("#editor-area").focus(), 50);
  }

  function bindEditor() {
    $("#editor-close").addEventListener("click", () => closeModal("#modal-editor"));
    $("#editor-fill").addEventListener("click", () => {
      $("#editor-area").value = Jeu.pageBoilerplate(G.state);
      $("#editor-area").focus();
    });
    $("#editor-save").addEventListener("click", () => {
      const content = $("#editor-area").value;
      Jeu.writeFile(G.state, editorFile, content);
      const fb = $("#editor-feedback");

      // résolution d'un conflit de fusion
      if (G.state.merge && editorFile === G.state.merge.file) {
        const r = Jeu.validateConflictResolution(content);
        if (r.ok) {
          G.state.merge.resolved = true;
          G.state.flags.conflictResolved = true;
          fb.className = "editor-feedback ok";
          fb.textContent = "✅ Conflit résolu : les marqueurs ont disparu !";
          closeAfterSave();
        } else {
          fb.className = "editor-feedback err";
          fb.textContent = r.reason;
        }
        return;
      }

      if (editorFile !== G.state.perso.page) {
        fb.className = "editor-feedback ok";
        fb.textContent = `Fichier ${editorFile} enregistré. (Pour le niveau, crée plutôt ${G.state.perso.page}.)`;
        closeAfterSave();
        return;
      }
      const check = Jeu.validatePageContent(content);
      if (check.ok) {
        G.state.flags.pageValid = true;
        fb.className = "editor-feedback ok";
        fb.textContent = "✅ Super, ta page est complète et bien structurée !";
        closeAfterSave();
      } else {
        fb.className = "editor-feedback err";
        fb.innerHTML = "Il manque encore : " + check.manques.map(escapeHtml).join(" ; ") +
          ".<br>Astuce : clique « ⚡ Insérer un squelette Bootstrap » pour une base correcte.";
      }
    });
  }

  function closeAfterSave() {
    setTimeout(() => {
      closeModal("#modal-editor");
      printLines([{ text: `Fichier « ${editorFile} » enregistré.`, cls: "t-ok" }]);
      renderPanels();
      if (!G.finished) checkCompletion();
      save();
      focusInput();
    }, 600);
  }

  /* ================================================================
     INDICES
     ================================================================ */
  function showHint() {
    const lvl = currentLevel();
    const hints = lvl.indices(G.state);
    const body = $("#hint-body");
    if (G.hintCursor === 0) G.hintsThisLevel++; // compte 1 dès qu'on demande de l'aide

    if (G.hintCursor < hints.length) {
      const step = document.createElement("div");
      step.className = "hint-step";
      step.textContent = hints[G.hintCursor];
      body.appendChild(step);
      G.hintCursor++;
    }
    // dernier recours : la solution
    if (G.hintCursor >= hints.length) {
      const sol = document.createElement("div");
      sol.className = "hint-step";
      sol.innerHTML = "<b>Solution :</b> <code>" + escapeHtml(lvl.solution(G.state)) + "</code>";
      body.appendChild(sol);
      $("#hint-more").classList.add("hidden");
    }
    openModal("#modal-hint");
  }

  function resetHintModal() {
    $("#hint-body").innerHTML = "";
    $("#hint-more").classList.remove("hidden");
  }

  /* ================================================================
     AIDE-MÉMOIRE (cheat sheet)
     ================================================================ */
  function buildCheatsheet() {
    const p = G.state ? G.state.perso : { branche: "moi/ma-page", page: "ma-page.html" };
    return `
      <h5 data-topic="config">1. Une seule fois</h5>
      <table>
        <tr><td><code>git config --global user.name "Nom"</code></td><td>Dire qui tu es</td></tr>
        <tr><td><code>git config --global user.email "mail"</code></td><td>Ton e-mail</td></tr>
      </table>
      <h5 data-topic="clone">2. Récupérer le projet</h5>
      <table>
        <tr><td><code>git clone &lt;url&gt;</code></td><td>Copier le dépôt GitHub</td></tr>
        <tr><td><code>cd site-web</code></td><td>Entrer dans le dossier</td></tr>
      </table>
      <h5 data-topic="travail">3. Travailler sur sa page</h5>
      <table>
        <tr><td><code>git switch -c ${escapeHtml(p.branche)}</code></td><td>Créer + aller sur sa branche</td></tr>
        <tr><td><code>git status</code></td><td>Voir l'état (ta boussole)</td></tr>
        <tr><td><code>git add ${escapeHtml(p.page)}</code></td><td>Indexer ses changements</td></tr>
        <tr><td><code>git commit -m "message"</code></td><td>Enregistrer un point de sauvegarde</td></tr>
      </table>
      <h5 data-topic="partage">4. Partager & rester synchro</h5>
      <table>
        <tr><td><code>git switch main</code> · <code>git pull</code></td><td>Récupérer le travail des autres</td></tr>
        <tr><td><code>git push -u origin ${escapeHtml(p.branche)}</code></td><td>Publier sa branche (1re fois)</td></tr>
        <tr><td><code>git push</code></td><td>Publier les fois suivantes</td></tr>
      </table>
      <h5 data-topic="github">5. Sur GitHub (dans le navigateur)</h5>
      <table>
        <tr><td>Pull Request</td><td>Proposer sa branche pour relecture, puis fusion dans main</td></tr>
      </table>
      <h5 data-topic="conflit">6. Push refusé / conflit de fusion</h5>
      <table>
        <tr><td><code>! [rejected] … (fetch first)</code></td><td>Quelqu'un a poussé avant toi → fais <code>git pull</code></td></tr>
        <tr><td><code>git pull</code></td><td>Récupère + tente de fusionner (peut créer un conflit)</td></tr>
        <tr><td>Marqueurs <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> <code>=======</code> <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code></td><td>Édite le fichier : garde le bon contenu, supprime ces lignes</td></tr>
        <tr><td><code>git add &lt;fichier&gt;</code> · <code>git commit</code> · <code>git push</code></td><td>Marque résolu, enregistre la fusion, puis pousse</td></tr>
      </table>
      <p class="t-dim">💻 Windows : ouvre <b>Git Bash</b>. Mac/Linux : le <b>Terminal</b>.</p>`;
  }

  function openCheatsheet() {
    $("#cheatsheet-body").innerHTML = buildCheatsheet();
    openModal("#modal-cheatsheet");
  }

  // ouvre l'aide-mémoire en surlignant la section utile au niveau courant
  function openCheatsheetForCurrentLevel() {
    openCheatsheet();
    const lvl = currentLevel();
    const topic = lvl && lvl.topic;
    const body = $("#cheatsheet-body");
    body.querySelectorAll(".cheat-highlight").forEach((el) => el.classList.remove("cheat-highlight"));
    if (topic) {
      const h = body.querySelector('h5[data-topic="' + topic + '"]');
      if (h) {
        h.classList.add("cheat-highlight");
        setTimeout(() => h.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
      }
    }
  }

  /* ================================================================
     MODE BAC À SABLE (entraînement libre, hors partie notée)
     ================================================================ */
  function startSandbox() {
    if (!G.state) return;
    G.sandbox = true;
    closeModal("#modal-menu");
    closeModal("#modal-victory");
    Jeu.ensureRepoReady(G.state);   // dépôt cloné + configuré, prêt à l'emploi (en mémoire)
    clearTerminal();
    printLines([
      { text: "🧪 Mode bac à sable", cls: "t-info" },
      { text: "Entraîne-toi librement : rien n'est noté, tu ne peux rien casser.", cls: "t-dim" },
      { text: "Quelques idées à essayer :", cls: "t-dim" },
      { text: "  • git status            → voir l'état du dépôt", cls: "t-dim" },
      { text: "  • git log --oneline     → l'historique des commits", cls: "t-dim" },
      { text: "  • git switch -c test    → créer une branche d'essai", cls: "t-dim" },
      { text: "  • edit index.html       → modifier une page", cls: "t-dim" },
      { text: '  • git add .  →  git commit -m "..."  →  git push', cls: "t-dim" },
      { text: "Pour revenir au jeu : menu ☰ → « Reprendre ».", cls: "t-tip" },
      { text: "" },
    ]);
    renderQuest();
    renderPanels();
    renderHUD();
    focusInput();
  }

  /* ================================================================
     MODALES (utilitaires)
     ================================================================ */
  function openModal(sel) { $(sel).classList.remove("hidden"); }
  function closeModal(sel) { $(sel).classList.add("hidden"); }

  function showToast(msg) {
    const t = $("#levelup-toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    requestAnimationFrame(() => t.classList.add("show"));
    setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => t.classList.add("hidden"), 400);
    }, 1300);
  }

  /* ================================================================
     SAUVEGARDE
     ================================================================ */
  function save() {
    if (!G.state) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1, state: G.state, levelIndex: G.levelIndex,
        score: G.score, stars: G.stars, totalMistakes: G.totalMistakes,
        finished: G.finished, mainDone: G.mainDone, quizzesDone: G.quizzesDone,
      }));
    } catch (e) { /* stockage indisponible : on continue sans sauvegarde */ }
  }

  // peek=true : ne fait que vérifier l'existence (sans charger dans G)
  function loadSave(peek) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !data.state) return false;
      if (peek) return true;
      G.state = data.state;
      G.levelIndex = data.levelIndex || 0;
      G.score = data.score || 0;
      G.stars = data.stars || {};
      G.totalMistakes = data.totalMistakes || 0;
      G.finished = !!data.finished;
      G.mainDone = !!data.mainDone;
      G.quizzesDone = data.quizzesDone || {};
      G.sandbox = false;
      return true;
    } catch (e) { return false; }
  }

  function wipeSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }

  /* ================================================================
     LIAISONS D'INTERFACE GLOBALES
     ================================================================ */
  function bindGlobalUI() {
    // terminal : saisie
    const input = $("#term-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const v = input.value;
        input.value = "";
        handleCommand(v);
      } else if (e.key === "ArrowUp") {
        if (G.history.length && G.histPos > 0) { G.histPos--; input.value = G.history[G.histPos]; }
        e.preventDefault();
      } else if (e.key === "ArrowDown") {
        if (G.histPos < G.history.length - 1) { G.histPos++; input.value = G.history[G.histPos]; }
        else { G.histPos = G.history.length; input.value = ""; }
        e.preventDefault();
      }
    });
    // cliquer le terminal = focus saisie
    $("#terminal").addEventListener("click", focusInput);
    // mettre à jour l'invite après chaque frappe (pour refléter la branche)
    const prompt = $("#term-prompt");
    const refreshPrompt = () => { if (G.state) prompt.textContent = Jeu.promptString(G.state) + " "; };
    input.addEventListener("focus", refreshPrompt);
    setInterval(refreshPrompt, 600);

    // HUD
    $("#btn-hint").addEventListener("click", showHint);
    $("#btn-cheatsheet").addEventListener("click", openCheatsheetForCurrentLevel);
    $("#btn-restart-level").addEventListener("click", restartLevel);
    $("#btn-menu").addEventListener("click", () => openModal("#modal-menu"));

    // indices
    $("#hint-more").addEventListener("click", () => { showHint(); });
    $("#hint-close").addEventListener("click", () => { closeModal("#modal-hint"); resetHintModal(); focusInput(); });

    // quiz de compréhension
    $("#quiz-continue").addEventListener("click", () => {
      closeModal("#modal-quiz");
      const f = G.pendingQuizContinue;
      G.pendingQuizContinue = null;
      if (f) f();
    });

    // menu
    $("#menu-bonus").addEventListener("click", () => { closeModal("#modal-menu"); startBonus(); });
    $("#menu-sandbox").addEventListener("click", startSandbox);
    $("#menu-cheatsheet").addEventListener("click", () => { closeModal("#modal-menu"); openCheatsheet(); });
    $("#menu-restart-game").addEventListener("click", () => {
      if (confirm("Effacer la sauvegarde et tout recommencer ?")) {
        wipeSave(); closeModal("#modal-menu"); location.reload();
      }
    });

    // cheat sheet
    $("#cheatsheet-print").addEventListener("click", () => window.print());
    $("#cheatsheet-close").addEventListener("click", () => closeModal("#modal-cheatsheet"));

    // victoire
    $("#victory-bonus").addEventListener("click", () => { closeModal("#modal-victory"); startBonus(); });
    $("#victory-sandbox").addEventListener("click", startSandbox);
    $("#victory-cheatsheet").addEventListener("click", () => { closeModal("#modal-victory"); openCheatsheet(); });
    $("#victory-replay").addEventListener("click", () => { wipeSave(); location.reload(); });

    bindEditor();
  }

  // démarre (ou relance) le chapitre bonus « conflit de fusion »
  function startBonus() {
    if (!G.state) return;
    G.finished = false;
    clearTerminal();
    printLines([
      { text: "🔀 Chapitre bonus : le conflit de fusion", cls: "t-info" },
      { text: "" },
    ]);
    beginLevel(lastMainIndex() + 1);
    focusInput();
  }

  function restartLevel() {
    // recommence le niveau courant proprement : on recharge l'état sauvegardé au début du niveau
    if (!G.state) return;
    if (!confirm("Recommencer ce niveau ? (tes commandes du niveau seront effacées de l'écran)")) return;
    printLines([{ text: "↻ On reprend ce niveau. Lis l'objectif et réessaie !", cls: "t-warn" }]);
    G.hintsThisLevel = 0; G.mistakesThisLevel = 0; G.hintCursor = 0;
    renderQuest(); renderPanels(); renderHUD(); focusInput();
  }

  /* ================================================================
     util
     ================================================================ */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // GO
  document.addEventListener("DOMContentLoaded", init);
})();
