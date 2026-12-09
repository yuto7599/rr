
(() => {
  "use strict";
  const {
    byId, roundCount, categories, focus, extra, firstOptions, classContext,
    prompts, reflectionOptions, getCategory, categoryLabel, headline, defaultRun, restore,
    feedback, choicesFor, begin, complete, canMoveOn, summaries
  } = FOR_YOU_GAME;

  const shapes = {
    play:'<path d="M9 5v14l11-7Z"/>',
    stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>',
    forward:'<path d="M6 8l6 6 6-6m-12 7 6 6 6-6"/>',
    heart:'<path d="M20.8 8.5c0 4.1-8.8 9.8-8.8 9.8S3.2 12.6 3.2 8.5a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z"/>',
    comment:'<path d="M21 11.3c0 4.3-4 7.6-9 7.6-1.1 0-2.2-.2-3.2-.5L4.2 20l1.1-4.2a7.1 7.1 0 0 1-2.3-4.5c0-4.3 4-7.6 9-7.6s9 3.3 9 7.6Z"/><path d="M8 11.5h.01m4 0h.01m4 0h.01" stroke-width="2.8"/>',
    share:'<path d="m14 4 7 6.8-7 6.7v-4.2c-4.6 0-7.9 1.7-11 5.7.6-7.6 4.4-10.8 11-11.5V4Z"/>',
    more:'<path d="M4 6h16M4 12h16M4 18h10"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    muted:'<path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="m16 10 5 5m0-5-5 5"/>',
    sound:'<path d="M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>'
  };
  const icon = name => `<svg class="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
  const htmlCodes = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
  const clean = value => String(value).replace(/[&<>"']/g, letter => htmlCodes[letter]);
  const numbers = new Intl.NumberFormat("ja-JP");
  const format = value => numbers.format(value);
  const compact = value => value >= 10000 ? (value / 10000).toFixed(1).replace(/\.0$/,"") + "万" : format(value);
  const pad = value => String(value).padStart(2,"0");
  const $ = id => document.getElementById(id);
  const phase = () => run.history.length === roundCount ? "done" : !run.current ? "ready" : complete(run.current) ? "post" : "rolling";
  const classSeen = () => run.history.some(entry => entry.id === "classroom")
    || (run.current?.id === "classroom" && run.current.answer !== null);
  const titleFor = entry => headline(entry);
  const displayedTitle = entry => flipped ? headline({ ...entry, frame: 1 - entry.frame }) : titleFor(entry);

  const stage = $("experience");
  const main = $("main");
  const machine = $("machine");
  const monitorContent = $("monitor-content");
  const monitor = monitorContent.parentElement;
  const decision = $("decision");
  const overlay = $("overlay");
  const sheet = $("sheet");
  const sheetBody = $("sheet-body");
  const spin = $("spin");
  const modeSettings = [...$("selector").querySelectorAll("[data-mode]")];
  const stopButtons = [...machine.querySelectorAll("[data-stop]")];
  const drums = stopButtons.map((_, i) => $("drum-" + i));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = "for-you.slot.v2:" + location.pathname;

  let run = read();
  let flipped = false;
  let showNumbers = true;
  let extraOpen = run.current?.watched ?? false;
  let clockStarted = null;
  let monitorVisible = true;
  let sheetType = null;
  let sheetFocus = null;
  let toastTimer = 0;
  let audioContext = null;

  function read() {
    try { return restore(sessionStorage.getItem(storageKey)); }
    catch { return defaultRun(); }
  }

  function save() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(run)); } catch {}
  }

  function accounting() {
    if (clockStarted !== null && run.current) run.current.times += Math.max(0, Math.floor(performance.now() - clockStarted));
    clockStarted = null;
  }

  function resumeClock() {
    if (clockStarted === null && phase() === "post" && overlay.hidden && document.visibilityState === "visible" && monitorVisible) {
      clockStarted = performance.now();
    }
  }

  function toast(message) {
    window.clearTimeout(toastTimer);
    $("toast").textContent = message;
    toastTimer = window.setTimeout(() => { $("toast").textContent = ""; }, 1550);
  }

  function note(frequency, wait = 0, length = .09, volume = .075) {
    if (!run.audio || !audioContext || audioContext.state !== "running") return;
    const beginAt = audioContext.currentTime + wait;
    const oscillator = audioContext.createOscillator();
    const level = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, beginAt);
    level.gain.setValueAtTime(.001, beginAt);
    level.gain.exponentialRampToValueAtTime(volume, beginAt + .014);
    level.gain.exponentialRampToValueAtTime(.001, beginAt + length);
    oscillator.connect(level);
    level.connect(audioContext.destination);
    oscillator.start(beginAt);
    oscillator.stop(beginAt + length + .012);
  }

  function updateSound() {
    $("sound").setAttribute("aria-pressed", String(run.audio));
    $("sound").querySelector("[data-icon]").innerHTML = icon(run.audio ? "sound" : "muted");
    $("sound-label").textContent = run.audio ? "音 ON" : "音 OFF";
  }

  async function toggleSound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) { toast("この環境では効果音を再生できません"); return; }
    run.audio = !run.audio;
    updateSound();
    save();
    if (!run.audio) {
      if (audioContext) void audioContext.suspend().catch(() => {});
      return;
    }
    try {
      audioContext ??= new Audio();
      await audioContext.resume();
      note(460);
      note(610,.055);
    } catch {
      run.audio = false;
      updateSound();
      save();
      toast("効果音を再生できませんでした");
    }
  }

  function audioOnGesture() {
    if (!run.audio) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audioContext ??= new Audio();
      if (audioContext.state !== "running") void audioContext.resume().catch(() => {});
    } catch {}
  }

  function photo(id, { className = "", alt = byId[id].alt, eager = false } = {}) {
    return `<img class="${className}" width="418" height="418" alt="${clean(alt)}" style="--photo-focus:${focus[id]}%" src="./assets/posts/${id}.jpg" ${eager ? 'fetchpriority="high"' : 'decoding="async"'}>`;
  }

  function popular(entry) {
    return byId[entry.id].comments.map(([author, text, likes, when], index) => ({
      author, text, likes: likes + Number(entry.commentLikes.includes(index)), when, index
    })).sort((a,b) => b.likes - a.likes || a.index - b.index);
  }

  function dummy(id, frame = 0) { return { id, frame, commentLikes: [] }; }

  function tile(i, entry, show = true) {
    if (i === 0) return `<div class="reel-tile reel-image">${photo(entry.id,{ alt: "" })}</div>`;
    if (i === 1) return `<div class="reel-tile reel-text"><b>${clean(displayedTitle(entry))}</b></div>`;
    const cue = popular(entry)[0];
    return `<div class="reel-tile reel-text reel-reaction"><div><b>「${clean(cue.text)}」</b><small ${show ? "" : "hidden"}>${compact(cue.likes)} いいね</small></div></div>`;
  }

  function renderReels() {
    const current = run.current;
    const input = phase();
    const thumbnails = ["cat","race","pudding","umbrella","oranges","octopus"];
    stopButtons.forEach((button, i) => {
      const locked = Boolean(current?.mask & (1 << i));
      button.disabled = input !== "rolling" || locked;
      button.innerHTML = "<span></span>" + (locked ? "停止" : "STOP");
      button.parentElement.classList.toggle("locked", locked);
      const key = locked ? `lock-${current.id}-${current.frame}-${flipped}-${showNumbers}-${current.commentLikes.join("_")}`
        : input === "rolling" ? `roll-${run.history.length}` : "ready";
      const drum = drums[i];
      if (drum.dataset.paint === key) return;
      drum.dataset.paint = key;
      if (locked) {
        drum.innerHTML = tile(i,current,showNumbers);
      } else if (input === "rolling" && !reduce.matches) {
        const turns = [0,1,2,0].map(j => dummy(thumbnails[(j + i * 2 + run.history.length) % thumbnails.length],j % 2));
        drum.innerHTML = `<div class="belt">${turns.map(entry => tile(i,entry)).join("")}</div>`;
      } else if (input === "rolling") {
        drum.innerHTML = '<div class="reel-tile reel-text"><b>回転中</b></div>';
      } else {
        drum.innerHTML = tile(i,dummy(thumbnails[i]));
      }
    });
  }

  function renderControls() {
    const current = run.current;
    const state = phase();
    const result = complete(current);
    const nextLabel = run.history.length + 1 === roundCount ? "行動記録を見る" : "次を回す";
    const waiting = result && !canMoveOn(current);
    spin.dataset.mode = state === "rolling" ? "stop" : "play";
    spin.querySelector("[data-icon]").innerHTML = icon(state === "rolling" ? "stop" : waiting ? "forward" : "play");
    $("spin-text").textContent = waiting ? "この場面を判断する" : result ? nextLabel : state === "rolling" ? "まとめて止める" : "おすすめを回す";
    spin.disabled = state === "done";
    $("spin-status").textContent = state === "rolling"
      ? "停止まで残り " + stopButtons.filter(button => !button.disabled).length + " 本"
      : waiting ? "映ったのは数秒。どう見えた？" : result ? "先へ進む前に、投稿への反応を選べる。" : "3本を好きな順に止められる。";
    const position = Math.min(run.history.length + 1,roundCount);
    $("round-id").textContent = pad(position);
    $("rounds").innerHTML = Array.from({length:roundCount},(_, i) => {
      const seen = run.history[i];
      const color = seen ? categories.find(category => category.key === getCategory(seen.id)).color : "";
      return `<li class="${seen ? "seen" : i + 1 === position ? "current" : ""}" aria-label="投稿 ${i+1} ${seen ? "閲覧済み" : i+1===position ? "現在" : "未閲覧"}"${color ? ' style="--stage-color:'+color+'"' : ""}></li>`;
    }).join("");
  }

  function renderTally() {
    const pool = complete(run.current) ? run.history.concat(run.current) : run.history;
    const {liked, commentOpens, shared} = summaries(pool);
    const values = {"tally-view":pool.length,"tally-like":liked,"tally-comments":commentOpens,"tally-share":shared};
    for (const [id, count] of Object.entries(values)) {
      const node = $(id);
      if (node.textContent === String(count)) continue;
      node.textContent = count;
      node.classList.remove("bump");
      if (!reduce.matches) window.requestAnimationFrame(() => node.classList.add("bump"));
    }
  }

  function reactionButton(action, symbol, label, pressed, accessible = label) {
    const accent = typeof pressed === "boolean" ? ` aria-pressed="${pressed}"` : "";
    return `<button type="button" class="reaction-button" data-act="${action}" aria-label="${accessible}"${accent}>${icon(symbol)}<span>${label}</span></button>`;
  }

  function renderMonitor() {
    const current = run.current;
    if (!complete(current)) {
      monitor.classList.add("waiting");
      $("monitor-status").textContent = current ? "回転中" : "待機中";
      const imageId = run.history.at(-1)?.id ?? "cat";
      monitorContent.innerHTML = `<div class="monitor-placeholder">${photo(imageId,{alt:"",eager:true})}
        <div><p>リールが止まると投稿が出る。</p><strong>次に見るものは？</strong></div></div>`;
      return;
    }
    const post = byId[current.id];
    const top = popular(current)[0];
    const source = post.source ? `<a class="source-link" href="${clean(post.source[1])}" rel="noopener noreferrer" target="_blank">${clean(post.source[0])}</a>` : "";
    monitor.classList.remove("waiting");
    $("monitor-status").textContent = "架空の投稿";
    monitorContent.innerHTML = `<article aria-labelledby="post-title">
      <div class="post-hero">
        ${photo(current.id,{eager:true})}
        <span class="byline">@${clean(post.author)}　${clean(post.tag)}</span>
        <h2 id="post-title" tabindex="-1">${clean(displayedTitle(current))}</h2>
        <p class="count-line" data-numeric>${compact(post.views)} 表示 ／ <span id="like-count">${format(post.likes+Number(current.liked))}</span> いいね</p>
      </div>
      <div class="post-below">
        <p>${clean(post.caption)}</p>
        <p class="sample">「${clean(top.text)}」<span data-numeric>${format(top.likes)} いいね</span></p>
        <div class="reactions" aria-label="投稿への反応">
          ${reactionButton("watch","more","もう少し見る",extraOpen)}
          ${reactionButton("like","heart","いいね",current.liked)}
          ${reactionButton("comments","comment","コメント")}
          ${reactionButton("share","share",current.shared ? "共有済み" : "共有",undefined,"模擬共有")}
        </div>
        <p id="watch-detail" class="reaction-detail" ${extraOpen ? "" : "hidden"}>${clean(extra[current.id].detail)}</p>
        ${source}
        <div class="current-controls"><button class="button" type="button" data-act="advance">${canMoveOn(current) ? (run.history.length + 1 === roundCount ? "行動記録を見る" : "次を回す") : "この場面をどう見る？"}</button></div>
      </div>
    </article>`;
    refreshCounts();
  }

  function refreshCounts() {
    monitorContent.querySelectorAll("[data-numeric]").forEach(node => { node.hidden = !showNumbers; });
  }

  function renderDecision() {
    const current = run.current;
    if (!complete(current) || current.id !== "classroom") { decision.hidden = true; return; }
    decision.hidden = false;
    const options = firstOptions.map((choice,i) => `<button type="button" class="button outline" data-act="judge" data-index="${i}">${clean(choice)}</button>`).join("");
    if (current.answer === null) {
      decision.innerHTML = `<p class="eyebrow">あの数秒を見て</p>
        <h2 id="decision-title" tabindex="-1">この場面をどう見る？</h2>
        <p>立ち上がった姿と、いくつかのコメントが見えている。受け取った印象にいちばん近いものを選んでみる。</p>
        <div class="choices" aria-label="最初の判断" role="group">${options}</div>
        <button type="button" class="text-button" data-act="skip-judge">答えを選ばず背景を見る</button>`;
      return;
    }
    decision.innerHTML = `<p class="eyebrow">映っていなかったこと</p>
      <h2 id="decision-title" tabindex="-1">撮影は、途中から始まった。</h2>
      <p>最初の回答　${current.answer < 0 ? "回答せず背景を見た" : "「" + clean(firstOptions[current.answer]) + "」"}</p>
      <dl class="context-list">
        ${classContext.map(([label, detail]) => `<div><dt>${clean(label)}</dt><dd>${clean(detail)}</dd></div>`).join("")}
      </dl>
      <p>からかいが続いていたことと、周りが驚いて授業が止まったこと。両方を知った上で、最初は何を根拠に判断したか考えてみる。</p>
      <div class="framing-preview" aria-label="同じ場面で見出しと反応数を比較">
        ${photo(current.id,{alt:""})}
        <div><strong id="decision-headline">${clean(displayedTitle(current))}</strong>
          <p>「${clean(popular(current)[0].text)}」 <span id="decision-count" ${showNumbers ? "" : "hidden"}>${format(popular(current)[0].likes)} いいね</span></p></div>
      </div>
      <div class="choices" aria-label="見え方の比較">
        <button type="button" class="button outline" data-act="flip" aria-pressed="${flipped}">別の見出し</button>
        <button type="button" class="button outline" data-act="numbers" aria-pressed="${showNumbers}">反応数を表示</button>
      </div>
      <div class="choices" role="group" aria-label="背景を知ったあとの印象">
        ${reflectionOptions.map((option,i) => `<button type="button" class="button outline" data-act="reflect" data-index="${i}" aria-pressed="${current.reflected===i}">${clean(option)}</button>`).join("")}
      </div>
      <div class="choices"><button type="button" class="button" data-act="advance">次のおすすめを試す</button></div>`;
  }

  function renderSelector() {
    const box = $("selector");
    const next = run.history.length + Number(complete(run.current));
    box.hidden = !classSeen() || next >= roundCount;
    if (box.hidden) return;
    const pool = complete(run.current) ? [...run.history,run.current] : run.history;
    const choices = choicesFor(pool,run.mode);
    const total = choices.reduce((sum,choice)=>sum+choice.weight,0);
    modeSettings.forEach(button => {
      button.disabled = phase() === "rolling";
      button.setAttribute("aria-pressed",String(button.dataset.mode === run.mode));
    });
    $("chance-bars").innerHTML = choices.map(({label,weight,color}) => `
      <div class="chance"><span>${label}</span><strong>${weight ? weight + " / " + total : "候補なし"}</strong>
      <div class="bar" aria-hidden="true"><i style="width:${total ? weight/total*100 : 0}%;--bar-color:${color}"></i></div></div>`).join("");
  }

  function timeText(ms) {
    if (!ms) return "0秒";
    if (ms < 1000) return "1秒未満";
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    return m ? m + "分" + s % 60 + "秒" : s + "秒";
  }

  function renderSummary() {
    const log = run.history;
    const {buckets,liked,watched,shared,commentOpens,commentLikes} = summaries(log);
    const available = log.filter(entry => !entry.fixed);
    const shifted = available.filter(entry => entry.learned !== entry.equal).length;
    $("summary-intro").textContent = "抽選で出た " + available.length + " 回のうち、反応を加えると " + shifted + " 回で別の投稿になった。";
    $("summary-metrics").innerHTML = [
      [log.length,"見た投稿"],[watched,"もう少し見た"],[liked,"いいね"],[commentOpens,"コメントを開いた"],[shared,"模擬共有"]
    ].map(([count,label])=>`<div><strong>${count}</strong><span>${label}</span></div>`).join("");
    const longest = Math.max(1,...buckets.map(category=>category.ms));
    $("duration-chart").innerHTML = buckets.map(({label,ms,count,color})=>`
      <div class="duration-row"><p><span>${label} <small>${count} 件</small></span><strong>${timeText(ms)}</strong></p>
      <div class="bar" aria-hidden="true"><i style="width:${ms/longest*100}%;--bar-color:${color}"></i></div></div>`).join("");
    const judge = log.find(entry=>entry.id==="classroom");
    const first = judge?.answer >= 0 ? "「" + firstOptions[judge.answer] + "」" : "選択せず背景を見た";
    const later = judge?.reflected !== null ? reflectionOptions[judge?.reflected] : "";
    $("summary-answer").innerHTML = `<p>${clean(first)}</p>${later ? "<p>背景を知ったあと　「"+clean(later)+"」</p>" : ""}`;

    $("comparison").innerHTML = log.map((entry,i) => {
      if (entry.fixed) return "";
      const variants = [["learned","反応を反映",entry.learned],["equal","均等に抽選",entry.equal]];
      return `<div class="compare-row"><span>${pad(i+1)}件目</span>
        ${variants.map(([mode,label,id])=>`<div class="compare-item${entry.mode===mode ? " is-actual" : ""}">
          ${photo(id,{alt:""})}<div><small>${label}${entry.mode===mode ? " ／ 体験" : ""}</small><strong>${clean(byId[id].title)}</strong></div>
        </div>`).join("")}</div>`;
    }).join("");

    $("visit-log").innerHTML = log.map((entry,i)=>{
      const actions = [
        entry.watched ? "補足を表示" : "",
        entry.liked ? "いいね" : "",
        entry.commentOpens ? "コメントを " + entry.commentOpens + " 回表示" : "",
        entry.commentLikes.length ? "コメントにいいね " + entry.commentLikes.length + " 件" : "",
        entry.shared ? "模擬共有" : entry.skippedShare ? "共有を見送り" : ""
      ].filter(Boolean);
      return `<li><strong>${pad(i+1)}　${clean(titleFor(entry))}</strong><span>${timeText(entry.times)}</span>
        <small>${actions.length ? actions.join(" ／ ") : "表示のみ"}　反応の枠 ${feedback(entry)}</small></li>`;
    }).join("") + `<li><small>コメントへのいいね　合計 ${commentLikes} 件</small></li>`;
  }

  function frame() {
    const done = phase() === "done";
    stage.hidden = done;
    $("summary").hidden = !done;
    if (done) {
      renderSummary();
      return;
    }
    renderReels();
    renderControls();
    renderMonitor();
    renderTally();
    renderDecision();
    renderSelector();
    resumeClock();
  }

  function start() {
    const entry = begin(run);
    if (!entry) return;
    audioOnGesture();
    machine.classList.remove("bulk-stop","landed");
    run.current = entry;
    note(220,0,.075);
    note(340,.048,.08);
    frame();
    spin.focus({preventScroll:true});
    save();
  }

  function finalizeStop() {
    const current = run.current;
    if (!complete(current)) return;
    machine.classList.add("landed");
    renderControls();
    renderMonitor();
    renderTally();
    renderDecision();
    renderSelector();
    resumeClock();
    $("post-title").focus();
    note(420,.035,.105);
    note(628,.074,.12,.05);
  }

  function stopOne(i) {
    const entry = run.current;
    if (phase() !== "rolling" || (entry.mask & (1 << i))) return;
    entry.mask |= 1 << i;
    renderReels();
    if (complete(entry)) finalizeStop();
    else {
      renderControls();
      stopButtons.find(button=>!button.disabled)?.focus({preventScroll:true});
    }
    note(238 + i * 90);
    save();
  }

  function stopAll() {
    if (phase() !== "rolling") return;
    machine.classList.add("bulk-stop");
    run.current.mask = 7;
    renderReels();
    note(245,0); note(313,.04); note(377,.08);
    finalizeStop();
    save();
  }

  function advance() {
    const entry = run.current;
    if (!canMoveOn(entry)) {
      $("decision-title")?.focus();
      return;
    }
    accounting();
    run.history.push(entry);
    run.current = null;
    showNumbers = true;
    flipped = false;
    extraOpen = false;
    save();
    if (phase() === "done") {
      frame();
      $("summary-title").focus();
    } else {
      start();
      machine.scrollIntoView({ block:"nearest" });
    }
  }

  function spinAction() {
    switch (phase()) {
      case "ready": start(); break;
      case "rolling": stopAll(); break;
      case "post": advance(); break;
    }
  }

  function updatePostReaction() {
    renderTally();
    renderSelector();
    save();
  }

  function watch(button) {
    const entry = run.current;
    if (!complete(entry)) return;
    extraOpen = !extraOpen;
    if (extraOpen) entry.watched = true;
    $("watch-detail").hidden = !extraOpen;
    button.setAttribute("aria-pressed",String(extraOpen));
    updatePostReaction();
    if (extraOpen) note(330);
  }

  function like(button) {
    const entry = run.current;
    if (!complete(entry)) return;
    entry.liked = !entry.liked;
    button.setAttribute("aria-pressed",String(entry.liked));
    $("like-count").textContent = format(byId[entry.id].likes + Number(entry.liked));
    if (entry.liked) note(478);
    updatePostReaction();
  }

  function judge(answer) {
    const current = run.current;
    if (current?.id !== "classroom" || !complete(current) || current.answer !== null) return;
    current.answer = answer;
    renderControls();
    renderMonitor();
    renderDecision();
    renderSelector();
    $("decision-title").focus();
    toast("次の抽選方式を選べるようになった");
    save();
  }

  function reset() {
    dismissSheet(false);
    accounting();
    const audio = run.audio;
    run = defaultRun();
    run.audio = audio;
    flipped = false;
    showNumbers = true;
    extraOpen = false;
    machine.classList.remove("bulk-stop","landed");
    frame();
    spin.focus();
    save();
  }

  function openSheet(title, content, kind) {
    if (overlay.hidden) {
      accounting();
      save();
      sheetFocus = document.activeElement;
      if (!history.state?.forYouSlotOverlay) history.pushState({forYouSlotOverlay:true},"",location.href);
      main.inert = true;
      document.body.classList.add("sheet-open");
      overlay.hidden = false;
    }
    sheetType = kind;
    $("sheet-title").textContent = title;
    sheetBody.innerHTML = content;
    sheet.scrollTop = 0;
    sheet.focus({preventScroll:true});
  }

  function hideSheet(restoreFocus = true) {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove("sheet-open");
    main.inert = false;
    sheetBody.replaceChildren();
    sheetType = null;
    if (restoreFocus) sheetFocus?.focus({preventScroll:true});
    sheetFocus = null;
    resumeClock();
  }

  function dismissSheet(restoreFocus = true) {
    hideSheet(restoreFocus);
    if (history.state?.forYouSlotOverlay) history.back();
  }

  function restoreSheet() {
    if (!overlay.hidden && !history.state?.forYouSlotOverlay) hideSheet();
    else if (overlay.hidden && history.state?.forYouSlotOverlay) history.replaceState(null,"",location.href);
  }

  function commentRows(order = "popular") {
    const current = run.current;
    const rows = popular(current);
    if (order === "posted") rows.sort((a,b) => a.index-b.index);
    return rows.map(({author,text,likes,when,index})=>`<li>
      <div><span class="comment-who">@${clean(author)} · ${clean(when)}</span><p>${clean(text)}</p></div>
      <button class="comment-react" type="button" data-act="comment-like" data-index="${index}" aria-pressed="${current.commentLikes.includes(index)}" aria-label="${clean(author)}のコメントにいいね">${icon("heart")}<span ${showNumbers ? "" : "hidden"}>${format(likes)}</span></button>
    </li>`).join("");
  }

  function comments() {
    if (!complete(run.current)) return;
    run.current.commentOpens += 1;
    updatePostReaction();
    openSheet("この投稿へのコメント",`
      <p class="fine">コメントと反応数はこの作品のための架空の設定。</p>
      <div class="segments button-row" role="group" aria-label="コメントの並び順">
        <button type="button" data-act="sort-comment" data-sort="popular" aria-pressed="true">人気順</button>
        <button type="button" data-act="sort-comment" data-sort="posted" aria-pressed="false">投稿順</button>
      </div>
      <ol id="comments-list" class="comments-list">${commentRows()}</ol>`,"comments");
  }

  function feedbackComment(button) {
    if (sheetType !== "comments") return;
    const i = Number(button.dataset.index);
    const current = run.current;
    const old = current.commentLikes.indexOf(i);
    const pressed = old < 0;
    if (pressed) current.commentLikes.push(i);
    else current.commentLikes.splice(old,1);
    button.setAttribute("aria-pressed",String(pressed));
    button.querySelector("span").textContent = format(byId[current.id].comments[i][2] + Number(pressed));
    const top = popular(current)[0];
    const excerpt = monitorContent.querySelector(".sample");
    if ($("decision-count")) $("decision-count").textContent = format(top.likes) + " いいね";
    if (excerpt) excerpt.innerHTML = `「${clean(top.text)}」<span data-numeric ${showNumbers ? "" : "hidden"}>${format(top.likes)} いいね</span>`;
    renderReels();
    save();
  }

  function share() {
    if (!complete(run.current)) return;
    if (run.current.shared) { toast("この投稿は模擬共有済み"); return; }
    const promptFirst = classSeen() && getCategory(run.current.id) === "conflict";
    const checklist = promptFirst ? `
      <fieldset class="share-checklist"><legend>共有前の四つの確認</legend>
        ${prompts.map(point=>`<label><input type="checkbox" data-share>${clean(point)}</label>`).join("")}
      </fieldset>` : "";
    openSheet(promptFirst ? "このまま広める？" : "この投稿を共有しますか？",`
      <p>${clean(titleFor(run.current))}</p>${checklist}
      <p class="fine">体験内の操作。外部に投稿は送信されません。</p>
      <div class="button-row">
        <button type="button" class="button" data-act="confirm-share" ${promptFirst ? "disabled" : ""}>模擬共有する</button>
        <button type="button" class="button outline" data-act="defer-share">共有を見送る</button>
      </div>`,"share");
  }

  function shareResult(shared) {
    if (sheetType !== "share") return;
    if (shared && [...sheetBody.querySelectorAll("[data-share]")].some(input => !input.checked)) return;
    if (shared) run.current.shared = true;
    else run.current.skippedShare = true;
    const shareButton = monitorContent.querySelector('[data-act="share"] span');
    if (shareButton && shared) shareButton.textContent = "共有済み";
    dismissSheet();
    updatePostReaction();
    toast(shared ? "模擬共有を記録した" : "共有を見送った");
  }

  function help() {
    openSheet("遊び方",`
      <ol><li>おすすめを回し、3本を好きな順で止める。</li><li>気になった投稿は、見続けたり反応したりできる。</li><li>教室の投稿から、次のおすすめの決まり方を変えられる。</li></ol>
      <p class="fine">1・3・5件目は作品の流れを作る場面。反応が影響するのは抽選で出る回です。スペースキーで回す・全部止める、1〜3で個別に止めることもできます。</p>
      <div class="button-row"><button class="button" type="button" data-act="close">ゲームへ</button></div>`,"help");
  }

  function confirmReset() {
    const menu = document.querySelectorAll(".menu")[0];
    if (menu?.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
    openSheet("最初から回す？",`
      <p>このタブのスロットの記録を消し、1件目に戻ります。</p>
      <div class="button-row"><button type="button" class="button" data-act="confirm-reset">記録を消して始める</button><button type="button" class="button outline" data-act="close">戻る</button></div>`,"reset");
  }

  const actions = {
    spin: spinAction, advance, watch, like, comments, share, help, sound: toggleSound,
    close: () => dismissSheet(), reset: confirmReset, "confirm-reset": reset,
    "confirm-share": () => shareResult(true), "defer-share": () => shareResult(false),
    "comment-like": feedbackComment,
    "sort-comment": button => {
      if (sheetType !== "comments") return;
      button.parentElement.querySelectorAll("button").forEach(option => option.setAttribute("aria-pressed",String(option === button)));
      $("comments-list").innerHTML = commentRows(button.dataset.sort);
    },
    judge: button => judge(Number(button.dataset.index)),
    "skip-judge": () => judge(-1),
    flip: button => {
      flipped = !flipped;
      const title = displayedTitle(run.current);
      $("post-title").textContent = title;
      $("decision-headline").textContent = title;
      button.setAttribute("aria-pressed",String(flipped));
      renderReels();
    },
    numbers: button => {
      showNumbers = !showNumbers;
      button.setAttribute("aria-pressed",String(showNumbers));
      refreshCounts();
      $("decision-count").hidden = !showNumbers;
      renderReels();
    },
    reflect: button => {
      run.current.reflected = Number(button.dataset.index);
      button.parentElement.querySelectorAll("button").forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
      save();
    }
  };

  document.addEventListener("click",event=>{
    const stop = event.target.closest("[data-stop]");
    if (stop && !stop.disabled) { stopOne(Number(stop.dataset.stop)); return; }
    const mode = event.target.closest("[data-mode]");
    if (mode?.matches("button[data-mode]") && modeSettings.includes(mode) && !mode.disabled && classSeen()) {
      run.mode = mode.dataset.mode;
      renderSelector();
      save();
      return;
    }
    const control = event.target.closest("[data-act]");
    if (control && !control.disabled) actions[control.dataset.act]?.(control);
  });

  sheetBody.addEventListener("change",event=>{
    if (!event.target.matches("[data-share]")) return;
    sheetBody.querySelector('[data-act="confirm-share"]').disabled = [...sheetBody.querySelectorAll("[data-share]")].some(input=>!input.checked);
  });

  document.addEventListener("keydown",event=>{
    if (!overlay.hidden) {
      if (event.key === "Escape") { event.preventDefault(); dismissSheet(); }
      if (event.key === "Tab") {
        const nodes = [...sheet.querySelectorAll("button:not(:disabled), input:not(:disabled), a[href], summary")];
        const first = nodes[0], last = nodes.at(-1);
        if (event.shiftKey && [sheet,first].includes(document.activeElement)) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first?.focus();
        }
      }
      return;
    }
    if (event.repeat || event.target.closest("a,button,input,summary") || event.metaKey || event.ctrlKey || event.altKey) return;
    if (phase() === "rolling" && /^[123]$/.test(event.key)) {
      event.preventDefault();
      stopOne(Number(event.key)-1);
    } else if (event.code === "Space" && ["ready","rolling"].includes(phase())) {
      event.preventDefault();
      spinAction();
    }
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([item])=>{
      monitorVisible = item.isIntersecting && item.intersectionRatio >= .20;
      if (monitorVisible) resumeClock();
      else { accounting(); save(); }
    },{threshold:.20}).observe(monitorContent);
  }
  window.addEventListener("popstate",restoreSheet);
  window.addEventListener("pagehide",()=>{accounting();save();});
  window.addEventListener("pageshow",resumeClock);
  document.addEventListener("visibilitychange",()=>{
    if (document.visibilityState === "visible") resumeClock();
    else { accounting(); save(); }
  });

  document.querySelectorAll("[data-icon]").forEach(node=>{node.innerHTML=icon(node.dataset.icon);});
  if (history.state?.forYouSlotOverlay) history.replaceState(null,"",location.href);
  $("sound").disabled = false;
  $("boot").hidden = true;
  updateSound();
  frame();
})();
