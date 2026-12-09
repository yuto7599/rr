(() => {
  "use strict";
  const { posts, firstOptions, reflectionOptions, classContext, prompts } = FOR_YOU_CONTENT;
  const lastPost = posts.length - 1;
  const classroomIndex = posts.findIndex(post => post.id === "classroom");

  const validNumber = value => Number.isFinite(value) && value >= 0 ? value : 0;
  const indexIn = (value, length) => Number.isInteger(value) && value >= 0 && value < length ? value : -1;
  const compact = value => value >= 10000
    ? (value / 10000).toFixed(1).replace(/\.0$/, "") + "万"
    : value.toLocaleString("ja-JP");
  const pad = value => String(value).padStart(2, "0");

  function createRun(saved = {}) {
    return {
      index: Math.max(0, indexIn(saved.index, posts.length)),
      seen: posts.map((_, i) => saved.seen?.[i] === true),
      times: posts.map((_, i) => validNumber(saved.times?.[i])),
      likes: posts.map((_, i) => saved.likes?.[i] === true),
      commentLikes: posts.map((post, i) => post.comments.map((_, j) => saved.commentLikes?.[i]?.[j] === true)),
      moves: Math.floor(validNumber(saved.moves)),
      scrollMoves: Math.floor(validNumber(saved.scrollMoves)),
      commentOpens: Math.floor(validNumber(saved.commentOpens)),
      shares: Math.floor(validNumber(saved.shares)),
      choice: indexIn(saved.choice, firstOptions.length),
      contextSeen: saved.contextSeen === true,
      reflection: indexIn(saved.reflection, reflectionOptions.length)
    };
  }

  function settleRun(state, index, input) {
    if (state.index !== index) {
      state.moves += 1;
      if (input === "scroll") state.scrollMoves += 1;
      state.index = index;
    }
    state.seen[index] = true;
  }

  function totalsFor(state) {
    const groups = {
      fun: { label: "娯楽の投稿", seen: 0, time: 0 },
      issue: { label: "社会問題を扱った投稿", seen: 0, time: 0 }
    };
    let postCount = 0;
    let commentsLiked = 0;
    posts.forEach((post, i) => {
      groups[post.type].time += state.times[i];
      if (state.seen[i]) {
        groups[post.type].seen += 1;
        postCount += 1;
      }
      commentsLiked += state.commentLikes[i].filter(Boolean).length;
    });
    return { groups, postCount, likedPosts: state.likes.filter(Boolean).length, commentsLiked };
  }

  function prettyTime(ms) {
    if (ms === 0) return "0秒";
    if (ms < 1000) return "1秒未満";
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes ? minutes + "分" + (seconds % 60) + "秒" : seconds + "秒";
  }

  function sortedComments(post, order) {
    const comments = post.comments.map(([author, body, likes, when], i) => ({ i, author, body, likes, when }));
    if (order === "popular") comments.sort((a, b) => b.likes - a.likes);
    return comments;
  }

  const icons = {
    heart: '<path d="M20.8 8.5c0 4.1-8.8 9.8-8.8 9.8S3.2 12.6 3.2 8.5a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z"/>',
    comment: '<path d="M21 11.3c0 4.3-4 7.6-9 7.6-1.1 0-2.2-.2-3.2-.5L4.2 20l1.1-4.2a7.1 7.1 0 0 1-2.3-4.5c0-4.3 4-7.6 9-7.6s9 3.3 9 7.6Z"/><path d="M8 11.5h.01m4 0h.01m4 0h.01" stroke-width="2.8"/>',
    share: '<path d="m14 4 7 6.8-7 6.7v-4.2c-4.6 0-7.9 1.7-11 5.7.6-7.6 4.4-10.8 11-11.5V4Z"/>',
    up: '<path d="m6.5 14 5.5-5.5 5.5 5.5"/>',
    down: '<path d="m6.5 10 5.5 5.5 5.5-5.5"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    chart: '<path d="M3 19.5h18M6 15.5v-4m6 4V5m6 10.5v-7"/>',
    play: '<path d="M9 6v12l9-6-9-6Z"/>',
    layers: '<path d="m12 3-9 5 9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const $ = id => document.getElementById(id);
  const main = $("main");
  const feed = $("feed");
  const stream = $("stream");
  const story = $("story");
  const overlay = $("overlay");
  const sheet = $("sheet");
  const sheetBody = $("sheet-body");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = "for-you.run.v1";
  const storyRoutes = new Set(["record", "analysis", "studio", "ending", "sources"]);

  function loadRun() {
    try {
      return createRun(JSON.parse(sessionStorage.getItem(storageKey)) || {});
    } catch {
      return createRun();
    }
  }

  let run = loadRun();
  let route = "";
  let clock = null;
  let scrollTimer = 0;
  let buttonTarget = null;
  let streamHeight = 0;
  let modal = null;
  let modalFocus = null;
  let toastTimer = 0;
  let lensOrder = "popular";
  let lensCounts = true;
  let studioCounts = true;

  function saveRun() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(run)); } catch {}
  }

  function art(post, eager = false) {
    const attributes = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
    return `<img class="post-art" src="./assets/posts/${post.id}.jpg" width="418" height="418"
      alt="${post.alt}" style="--focus-x:${post.focusX ?? 50}%" ${attributes}>`;
  }

  function renderFeed() {
    stream.innerHTML = posts.map((post, i) => {
      const firstHint = i === 0 ? '<p class="first-hint">上にスワイプ、または下のボタンで次へ</p>' : "";
      const source = post.source ? `<a class="post-source" href="${post.source[1]}" target="_blank" rel="noopener noreferrer">${post.source[0]}</a>` : "";
      const decision = i === classroomIndex ? '<button class="post-decision" type="button" data-op="decision">この場面をどう見る？</button>' : "";
      return `<article id="post-${i}" class="post" aria-label="投稿 ${i + 1}。${post.title}" style="--post-color:${post.color}">
        ${art(post, i === 0)}<div class="post-shade" aria-hidden="true"></div>
        <div class="post-copy">
          <p class="post-author"><span class="avatar" aria-hidden="true" style="--avatar:${post.color}">${post.avatar}</span>@${post.author}</p>
          <h2 class="post-title">${post.title}</h2>
          <p class="post-caption">${post.caption}</p>
          <p class="post-meta">${post.tag}<span aria-hidden="true">·</span>${compact(post.views)} 表示</p>
          ${source}${decision}${firstHint}
        </div>
        <nav class="post-actions" aria-label="投稿への反応">
          <button class="action" type="button" data-op="like" data-post="${i}" aria-label="いいね" aria-pressed="false">${icon("heart")}<span>${compact(post.likes)}</span></button>
          <button class="action" type="button" data-op="comments" data-post="${i}" aria-label="コメントを開く">${icon("comment")}<span>${compact(post.commentsCount)}</span></button>
          <button class="action" type="button" data-op="feed-share" data-post="${i}" aria-label="疑似共有を開く">${icon("share")}<span>共有</span></button>
        </nav>
      </article>`;
    }).join("");
    $("studio-media").innerHTML = art(posts[classroomIndex]);
    document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = icon(element.dataset.icon); });
    updateAllLikes();
  }

  function updateLike(i) {
    const element = $("post-" + i).querySelector('[data-op="like"]');
    const value = posts[i].likes + Number(run.likes[i]);
    element.setAttribute("aria-pressed", String(run.likes[i]));
    element.setAttribute("aria-label", (run.likes[i] ? "いいねを取り消す" : "いいねする") + "。現在" + value.toLocaleString("ja-JP") + "件");
    element.querySelector("span").textContent = compact(value);
  }

  function updateAllLikes() { posts.forEach((_, i) => updateLike(i)); }

  function updateFeedPosition() {
    const current = run.index;
    posts.forEach((_, i) => {
      const post = $("post-" + i);
      const active = i === current;
      if (!active && post.contains(document.activeElement)) stream.focus({ preventScroll: true });
      post.inert = !active;
      post.setAttribute("aria-hidden", String(!active));
      post.querySelectorAll("button, a").forEach(element => { element.tabIndex = active ? 0 : -1; });
    });
    const index = pad(current + 1);
    $("feed-position").textContent = index + " / " + pad(posts.length);
    $("desk-position").innerHTML = index + "<span> / " + pad(posts.length) + "</span>";
    $("feed-progress").innerHTML = posts.map((_, i) => i < current
      ? '<i class="is-past"></i>'
      : i === current ? '<i class="is-current"></i>' : "<i></i>").join("");
    const prev = feed.querySelector('[data-op="prev"]');
    const next = feed.querySelector('[data-op="next"]');
    prev.disabled = current === 0;
    const finalPost = current === lastPost;
    next.setAttribute("aria-label", finalPost ? "行動記録を開く" : "次の投稿");
    next.title = finalPost ? "行動記録を開く" : "次の投稿";
    next.querySelector("span").innerHTML = icon(finalPost ? "chart" : "down");
  }

  function stopClock() {
    if (!clock) return;
    run.times[clock.index] += Math.max(0, performance.now() - clock.start);
    clock = null;
  }

  function startClock() {
    if (clock || route !== "feed" || !overlay.hidden || document.visibilityState !== "visible" || scrollTimer || !stream.clientHeight) return;
    clock = { index: run.index, start: performance.now() };
    run.seen[run.index] = true;
  }

  function finishScroll(resume = true) {
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    if (route === "feed" && stream.clientHeight) {
      const index = Math.max(0, Math.min(lastPost, Math.round(stream.scrollTop / stream.clientHeight)));
      const oldIndex = run.index;
      stopClock();
      settleRun(run, index, buttonTarget === null ? "scroll" : "button");
      if (oldIndex !== index) updateFeedPosition();
      saveRun();
    }
    buttonTarget = null;
    if (resume) startClock();
  }

  function alignStream() {
    if (!stream.clientHeight) return;
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    buttonTarget = null;
    streamHeight = stream.clientHeight;
    stream.scrollTop = run.index * streamHeight;
    updateFeedPosition();
    startClock();
    saveRun();
  }

  function scheduleSettle() {
    clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(finishScroll, 150);
  }

  function move(direction) {
    if (route !== "feed" || !overlay.hidden) return;
    if (direction > 0 && run.index === lastPost && buttonTarget === null) {
      navigate("record");
      return;
    }
    const from = buttonTarget ?? run.index;
    const target = Math.max(0, Math.min(lastPost, from + direction));
    if (target === from) return;
    stopClock();
    buttonTarget = target;
    stream.scrollTo({ top: target * stream.clientHeight, behavior: reducedMotion.matches ? "auto" : "smooth" });
    scheduleSettle();
  }

  function report() {
    const { groups, postCount, likedPosts, commentsLiked } = totalsFor(run);
    $("seen-total").innerHTML = postCount + "<small> / " + posts.length + "</small>";
    $("move-total").textContent = run.moves;
    $("scroll-total").textContent = "うちスクロールで " + run.scrollMoves + " 回";
    $("like-total").textContent = likedPosts;
    $("open-total").textContent = run.commentOpens;

    const longest = Math.max(1, groups.fun.time, groups.issue.time);
    $("category-times").innerHTML = Object.entries(groups).map(([type, { label, seen, time }]) => {
      const percent = time / longest * 100;
      return `<div><div class="time-label"><span>${label} <small>${seen} 本</small></span><strong>${prettyTime(time)}</strong></div>
        <div class="time-track" aria-hidden="true"><b class="${type}-time" style="width:${percent}%"></b></div></div>`;
    }).join("");

    $("first-answer").textContent = firstOptions[run.choice] ?? (run.contextSeen ? "最初の回答をせずに背景を見た" : "回答なし");
    $("reflection-answer").textContent = run.reflection < 0 ? "" : "背景を見た後の振り返り　「" + reflectionOptions[run.reflection] + "」";
    const rows = posts.map((post, i) => {
      const time = run.seen[i] ? prettyTime(run.times[i]) : "未閲覧";
      return `<tr><td>${post.title}</td><td>${time}</td><td>${run.likes[i] ? "あり" : "—"}</td></tr>`;
    }).join("");
    $("post-times").innerHTML = `<table class="log-table"><thead><tr><th scope="col">投稿</th><th scope="col">表示時間</th><th scope="col">いいね</th></tr></thead><tbody>${rows}</tbody></table>`;
    $("other-actions").textContent = "いいねしたコメント " + commentsLiked + " 件 ／ 模擬共有 " + run.shares + " 回";
  }

  function currentRoute() {
    const hash = location.hash.slice(1);
    return storyRoutes.has(hash) ? hash : "feed";
  }

  function navigate(to) {
    if (location.hash !== "#" + to && currentRoute() !== to) {
      if (history.state?.forYouSheet) history.replaceState(null, "", "#" + to);
      else history.pushState(null, "", "#" + to);
    }
    applyRoute();
  }

  function restoreRoute() {
    if (currentRoute() !== route) {
      applyRoute();
    } else if (!overlay.hidden && !history.state?.forYouSheet) {
      closeSheet();
    } else if (overlay.hidden && history.state?.forYouSheet) {
      history.replaceState(null, "", location.href);
    }
  }

  function applyRoute({ initial = false } = {}) {
    const next = currentRoute();
    const from = route;
    if (from === "feed" && next !== "feed") {
      if (scrollTimer) finishScroll(false);
      stopClock();
      saveRun();
    }
    if (from !== next) closeSheet(false);
    route = next;
    const inFeed = route === "feed";
    feed.hidden = !inFeed;
    story.hidden = inFeed;
    document.body.classList.toggle("show-feed", inFeed);
    document.body.classList.toggle("show-story", !inFeed);

    if (inFeed) {
      window.scrollTo(0, 0);
      alignStream();
      if (!initial && from !== next) stream.focus({ preventScroll: true });
      return;
    }

    report();
    document.querySelectorAll(".story-nav nav a").forEach(link => {
      if (link.getAttribute("href") === "#" + route) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    const target = $(route);
    if (route === "sources") target.open = true;
    window.requestAnimationFrame(() => {
      if (route !== next) return;
      target.scrollIntoView({ block: "start" });
      const focus = target.querySelector(route === "sources" ? "summary" : "h2");
      if (!initial) focus?.focus({ preventScroll: true });
    });
  }

  function openSheet(title, content, options = {}) {
    if (overlay.hidden) {
      if (scrollTimer) finishScroll(false);
      stopClock();
      saveRun();
      modalFocus = document.activeElement;
      history.pushState({ forYouSheet: true }, "", location.href);
      main.inert = true;
      document.body.classList.add("modal-open");
      overlay.hidden = false;
    }
    modal = options;
    $("sheet-title").textContent = title;
    sheetBody.innerHTML = content;
    sheet.scrollTop = 0;
    sheet.focus({ preventScroll: true });
  }

  function closeSheet(restoreFocus = true) {
    if (overlay.hidden) return;
    overlay.hidden = true;
    sheetBody.replaceChildren();
    modal = null;
    main.inert = false;
    document.body.classList.remove("modal-open");
    if (restoreFocus) {
      modalFocus?.focus({ preventScroll: true });
      startClock();
    }
    modalFocus = null;
  }

  function dismissSheet(restoreFocus = true) {
    closeSheet(restoreFocus);
    if (history.state?.forYouSheet) history.back();
  }

  function notify(message) {
    const toast = $("toast");
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2200);
  }

  function commentMarkup(postIndex, order, counts, canLike) {
    const post = posts[postIndex];
    return sortedComments(post, order).map(({ i, author, body, likes, when }) => {
      const liked = run.commentLikes[postIndex][i];
      const value = compact(likes + Number(liked));
      const reaction = canLike
        ? `<button class="comment-like" type="button" data-op="comment-like" data-post="${postIndex}" data-index="${i}" aria-pressed="${liked}" aria-label="${author}のコメントにいいね">${icon("heart")}<span>${value}</span></button>`
        : counts ? `<span class="comment-count" aria-label="いいね${value}件">${value}</span>` : "";
      return `<li><span class="avatar" aria-hidden="true" style="--avatar:${post.color}">${author.slice(0, 2).toUpperCase()}</span>
        <div><span class="comment-name">@${author} <span class="comment-meta">${when}</span></span><span class="comment-text">${body}</span></div>${reaction}</li>`;
    }).join("");
  }

  function showComments(i) {
    run.commentOpens += 1;
    const next = i === classroomIndex ? '<button class="btn btn-dark" type="button" data-op="decision">この場面をどう見る？</button>' : "";
    openSheet(compact(posts[i].commentsCount) + "件のコメント", `
      <p class="fine">人気順・コメントと件数は架空です。</p>
      <ol class="comment-list">${commentMarkup(i, "popular", true, true)}</ol>
      <div class="comments-foot">${next || '<button class="btn btn-outline" type="button" data-op="close">フィードに戻る</button>'}</div>`);
  }

  function flipCommentLike(button) {
    const postIndex = Number(button.dataset.post);
    const index = Number(button.dataset.index);
    const [author, , base] = posts[postIndex].comments[index];
    const liked = !run.commentLikes[postIndex][index];
    run.commentLikes[postIndex][index] = liked;
    button.setAttribute("aria-pressed", String(liked));
    button.setAttribute("aria-label", author + (liked ? "のコメントのいいねを取り消す" : "のコメントにいいね"));
    button.querySelector("span").textContent = compact(base + Number(liked));
    renderStudio();
    saveRun();
  }

  function contextMarkup() {
    return `<dl class="context-list">${classContext.map(([when, what]) => `<div><dt>${when}</dt><dd>${what}</dd></div>`).join("")}</dl>`;
  }

  function openDecision() {
    if (run.contextSeen) {
      showReveal();
      return;
    }
    const top = sortedComments(posts[classroomIndex], "popular")[0];
    openSheet("この場面をどう見る？", `
      <p>授業中、生徒が大きな声を上げて立ち上がった。映っているのはその数秒。</p>
      <div class="decision-comment">
        <p class="fine">反応の多いコメント · ${compact(top.likes + Number(run.commentLikes[classroomIndex][top.i]))} いいね</p>
        <p>「${top.body}」</p>
      </div>
      <div class="choice-list" role="group" aria-label="最初の判断">
        ${firstOptions.map((label, i) => `<button class="btn btn-outline choice" type="button" data-op="choice" data-index="${i}">${label}</button>`).join("")}
      </div>
      <button class="text-button sheet-link" type="button" data-op="skip-choice">回答せずに背景を見る</button>`);
  }

  function showReveal() {
    openSheet("画面に入らなかった時間", `
      <p class="fine">架空の設定 ／ ${run.choice >= 0 ? "最初の回答「" + firstOptions[run.choice] + "」" : "最初の回答なし"}</p>
      ${contextMarkup()}
      <p>からかわれていたことを知ると、同じ場面の見え方が変わる。授業への影響も残る。最初の投稿だけで、どこまで言えただろう。</p>
      <div class="reflection">
        <p class="subhead">背景を知って、判断は変わった？</p>
        <div class="segment" role="group" aria-label="判断の振り返り">
          ${reflectionOptions.map((label, i) => `<button type="button" data-op="reflection" data-index="${i}" aria-pressed="${run.reflection === i}">${label}</button>`).join("")}
        </div>
      </div>
      <details class="detail-row comment-lens">
        <summary>同じコメントの見え方を変える</summary>
        <div class="lens-controls">
          <p class="fine">切り替えた後、読む順番と目に留まる意見に注目してみよう。</p>
          <div class="segment" role="group" aria-label="コメントの表示順">
            <button type="button" data-op="lens-order" data-value="popular" aria-pressed="${lensOrder === "popular"}">人気順</button>
            <button type="button" data-op="lens-order" data-value="posted" aria-pressed="${lensOrder === "posted"}">投稿順</button>
          </div>
          <button type="button" class="toggle" data-op="lens-counts" aria-pressed="${lensCounts}">反応数を表示<span class="switch"></span></button>
        </div>
        <ol id="lens-list" class="comment-list">${commentMarkup(classroomIndex, lensOrder, lensCounts, false)}</ol>
      </details>
      <div class="button-row">
        <button class="btn btn-dark" type="button" data-op="record">自分の行動記録を見る</button>
        <button class="btn btn-outline" type="button" data-op="close">投稿に戻る</button>
      </div>`);
  }

  function renderStudio() {
    const post = posts[classroomIndex];
    const values = compact(post.views) + " 表示　·　" + compact(post.likes + Number(run.likes[classroomIndex])) + " いいね";
    $("studio-counts").textContent = studioCounts ? values : "反応数は非表示";
    $("studio-list").innerHTML = commentMarkup(classroomIndex, "popular", studioCounts, false);
    $("studio").querySelector('[data-op="studio-counts"]').setAttribute("aria-pressed", String(studioCounts));
  }

  function studioContext() {
    openSheet("背景と情報源", `
      <p class="subhead">分かっていること</p>
      ${contextMarkup()}
      <p class="subhead">情報源と、分かっていないこと</p>
      <p>撮影前と撮影後は、教室にいた生徒と先生の話を集めたという設定です。元の映像全体や、公開への本人の同意は確認できていません。</p>
      <p class="fine">人物・出来事・再現画像は架空です。</p>
      <div class="button-row"><button class="btn btn-dark" type="button" data-op="close">投稿に戻る</button></div>`);
  }

  function openShare(postIndex, improved) {
    if (improved) {
      openSheet("広める前に、確認する", `
        <p>何を確かめたか、自分で選んでみよう。判断材料が足りなければ、共有を見送れる。</p>
        <fieldset class="share-checklist"><legend class="subhead">四つの確認項目</legend>
          ${prompts.map(label => `<label><input type="checkbox" data-share-check>${label}</label>`).join("")}
        </fieldset>
        <p class="fine">四つを確認すると共有を試せます。この操作で外部への送信は発生しません。</p>
        <div class="button-row">
          <button class="btn btn-dark" type="button" data-op="confirm-share" disabled>共有を試す</button>
          <button class="btn btn-outline" type="button" data-op="pass-share">共有を見送る</button>
        </div>`, { share: "studio" });
      return;
    }
    openSheet("投稿を共有", `
      <p>${posts[postIndex].title}</p>
      <p class="fine">体験内での模擬共有です。外部への送信は発生しません。</p>
      <div class="button-row">
        <button class="btn btn-dark" type="button" data-op="confirm-share">共有を試す</button>
        <button class="btn btn-outline" type="button" data-op="close">戻る</button>
      </div>`, { share: "feed" });
  }

  function shareResult(shared) {
    if (!modal?.share) return;
    const mode = modal.share;
    if (mode === "studio" && shared && [...sheetBody.querySelectorAll("[data-share-check]")].some(input => !input.checked)) return;
    dismissSheet();
    if (mode === "feed" && shared) {
      run.shares += 1;
      saveRun();
      notify("模擬共有を記録しました");
    } else if (mode === "studio") {
      const status = $("studio-feedback");
      status.textContent = shared ? "共有を試しました。外部への送信は発生していません。" : "共有を見送りました。投稿はそのまま確認できます。";
      status.hidden = false;
    }
  }

  function about() {
    openSheet("この作品について", `
      <p class="subhead">誰かの悲劇も、あなたへのおすすめ。</p>
      <p class="sheet-copy">「FOR YOU.」は、高校の論理国語で現代の「精神の麻痺」を考えるための体験型ドキュメンタリーです。</p>
      <p class="sheet-copy">フィードの人物、出来事、反応数は架空。画像は生成した再現イメージです。実在する資料と動画には、発信元へのリンクを付けています。</p>
      <p class="sheet-copy">体験の操作と表示時間は、このブラウザのタブにだけ保存します。運営者への送信や外部SNSへの共有は発生しません。</p>
      <div class="button-row">
        <button class="btn btn-outline" type="button" data-op="reset">記録を消してやり直す</button>
        <button class="btn btn-dark" type="button" data-op="close">閉じる</button>
      </div>`);
  }

  function resetExperience() {
    stopClock();
    if (route === "feed") dismissSheet(false);
    run = createRun();
    lensOrder = "popular";
    lensCounts = true;
    studioCounts = true;
    $("studio-feedback").hidden = true;
    clearTimeout(toastTimer);
    $("toast").hidden = true;
    story.querySelectorAll("details").forEach(detail => { detail.open = false; });
    saveRun();
    updateAllLikes();
    renderStudio();
    navigate("feed");
    if (route === "feed") stream.focus({ preventScroll: true });
  }

  const actions = {
    about,
    prev: () => move(-1),
    next: () => move(1),
    record: () => navigate("record"),
    close: () => dismissSheet(),
    like: (button, post) => {
      run.likes[post] = !run.likes[post];
      updateLike(post);
      if (post === classroomIndex) renderStudio();
      saveRun();
    },
    comments: (button, post) => showComments(post),
    "comment-like": flipCommentLike,
    "feed-share": (button, post) => openShare(post, false),
    decision: openDecision,
    choice: (button) => {
      if (run.contextSeen) return;
      run.choice = indexIn(Number(button.dataset.index), firstOptions.length);
      run.contextSeen = true;
      saveRun();
      showReveal();
    },
    "skip-choice": () => {
      run.contextSeen = true;
      saveRun();
      showReveal();
    },
    reflection: (button) => {
      run.reflection = indexIn(Number(button.dataset.index), reflectionOptions.length);
      button.parentElement.querySelectorAll("button").forEach(option => {
        option.setAttribute("aria-pressed", String(option === button));
      });
      saveRun();
    },
    "lens-order": (button) => {
      lensOrder = button.dataset.value;
      button.parentElement.querySelectorAll("button").forEach(option => {
        option.setAttribute("aria-pressed", String(option === button));
      });
      $("lens-list").innerHTML = commentMarkup(classroomIndex, lensOrder, lensCounts, false);
    },
    "lens-counts": (button) => {
      lensCounts = !lensCounts;
      button.setAttribute("aria-pressed", String(lensCounts));
      $("lens-list").innerHTML = commentMarkup(classroomIndex, lensOrder, lensCounts, false);
    },
    "studio-counts": () => { studioCounts = !studioCounts; renderStudio(); },
    "studio-context": studioContext,
    "studio-share": () => openShare(classroomIndex, true),
    "confirm-share": () => shareResult(true),
    "pass-share": () => shareResult(false),
    reset: () => openSheet("最初から体験する？", `
      <p>このタブの行動記録と選択を消して、最初の投稿に戻ります。</p>
      <div class="button-row">
        <button class="btn btn-dark" type="button" data-op="confirm-reset">記録を消して始める</button>
        <button class="btn btn-outline" type="button" data-op="close">戻る</button>
      </div>`),
    "confirm-reset": resetExperience
  };

  document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-op]");
    if (trigger && !trigger.disabled) actions[trigger.dataset.op]?.(trigger, Number(trigger.dataset.post));
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      navigate(link.getAttribute("href").slice(1));
    }
  });

  sheetBody.addEventListener("change", event => {
    if (!event.target.matches("[data-share-check]")) return;
    sheetBody.querySelector('[data-op="confirm-share"]').disabled =
      [...sheetBody.querySelectorAll("[data-share-check]")].some(input => !input.checked);
  });

  document.addEventListener("keydown", event => {
    if (!overlay.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissSheet();
      }
      if (event.key === "Tab") {
        const items = [...sheet.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href], summary')]
          .filter(element => element.getClientRects().length > 0);
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
      return;
    }
    if (route !== "feed" || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    }
  });

  stream.addEventListener("scroll", () => {
    if (route !== "feed" || !stream.clientHeight) return;
    if (buttonTarget === null && Math.abs(stream.scrollTop - run.index * stream.clientHeight) < 2 && !scrollTimer) return;
    stopClock();
    scheduleSettle();
  }, { passive: true });

  function resizeFeed() {
    if (route === "feed" && stream.clientHeight !== streamHeight) alignStream();
  }

  if ("ResizeObserver" in window) new ResizeObserver(resizeFeed).observe(stream);
  window.addEventListener("resize", resizeFeed);
  window.addEventListener("popstate", restoreRoute);
  window.addEventListener("hashchange", restoreRoute);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      stopClock();
      saveRun();
    } else startClock();
  });
  window.addEventListener("pagehide", () => {
    stopClock();
    saveRun();
  });
  window.addEventListener("pageshow", () => {
    resizeFeed();
    startClock();
  });

  if (history.state?.forYouSheet) history.replaceState(null, "", location.href);
  renderFeed();
  renderStudio();
  applyRoute({ initial: true });
})();
