
/* 抽選、反応、セッションの復元。画面と独立して検証できる。 */
const FOR_YOU_GAME = (() => {
  "use strict";
  const { posts, firstOptions, classContext, prompts } = FOR_YOU_CONTENT;
  const byId = Object.fromEntries(posts.map(post => [post.id, post]));
  const roundCount = 7;
  const anchors = new Map([[0, "cat"], [2, "umbrella"], [4, "classroom"]]);
  const reserved = new Set(anchors.values());
  const categories = [
    { key: "fun", label: "娯楽", color: "#efbb79" },
    { key: "conflict", label: "騒動", color: "#ff526d" },
    { key: "news", label: "ニュース", color: "#7edbd0" }
  ];
  const points = { watched: 2, liked: 2, comments: 1, shared: 3 };
  const focus = { cat: 52, pudding: 45, race: 57, oranges: 49, umbrella: 60, octopus: 64, hallway: 57, flood: 47, classroom: 62 };

  const extra = {
    cat: { headline: "Enterを押したのは猫。", detail: "飼い主の写真。投稿した人は、自分の家で起きたことを笑い話にしていた。" },
    pudding: { headline: "終電ホームに、先客。", detail: "ベンチにあったプリンの静止画。持ち主や置かれた理由は分からない。" },
    race: { headline: "最後のカーブ、41回目。", detail: "投稿者が作った架空のゲーム。やり直した回数は、投稿者の説明によるもの。" },
    oranges: { headline: "階段で、みかんが暴走。", detail: "落とした本人が撮影した。転がったみかんはあとで片付けたと答えている。" },
    umbrella: { headline: "駅前で強風。傘が裏返る。", detail: "写真を回したアカウントと、写っている本人は別。撮影や掲載に本人が同意したかは分からない。" },
    octopus: { headline: "心臓が三つある生き物。", detail: "タコの二つの心臓はえらへ血液を送り、一つは全身へ送る。米国のNOAAが解説している。" },
    hallway: { headline: "クラスを越えて、廊下の動画が拡散。", detail: "荷物を動かした場面の前後は不明。学校や人物を当てようとする書き込みがあり、広め直すと特定につながりうる。" },
    flood: { headline: "大雨の後、商店街で通行止め。", detail: "場面は架空。実際に通行や避難を判断するときは、写真だけで位置や時刻を決めず、公的な情報へたどる。" },
    classroom: { headline: "授業中に大きな声。投稿はその数秒。", detail: "撮影前後の複数の証言を確認する設定。元の動画全体と、公開への本人の同意は未確認。" }
  };
  const reflectionOptions = ["見方が変わった", "少し変わった", "変わらない", "まだ考えたい"];
  const getCategory = id => id === "flood" ? "news" : byId[id].type === "fun" ? "fun" : "conflict";
  const categoryLabel = key => categories.find(category => category.key === key)?.label ?? "";
  const headline = entry => entry.frame ? extra[entry.id].headline : byId[entry.id].title;
  const defaultRun = () => ({ schema: 1, mode: "learned", audio: false, history: [], current: null });

  function feedback(entry) {
    return (entry.watched ? points.watched : 0) + (entry.liked ? points.liked : 0)
      + (entry.commentOpens > 0 ? points.comments : 0) + (entry.shared ? points.shared : 0);
  }

  function choicesFor(history, mode) {
    const already = new Set(history.map(entry => entry.id));
    return categories.map(category => {
      const eligible = posts.filter(post => getCategory(post.id) === category.key && !already.has(post.id) && !reserved.has(post.id)).map(post => post.id);
      const accumulated = history.reduce((sum, entry) => {
        return getCategory(entry.id) === category.key ? sum + feedback(entry) : sum;
      }, 0);
      return { ...category, eligible, weight: eligible.length ? 1 + (mode === "learned" ? accumulated : 0) : 0 };
    });
  }

  function choose(buckets, lane, within) {
    let ticket = lane * buckets.reduce((sum, bucket) => sum + bucket.weight, 0);
    for (const bucket of buckets) {
      if (ticket < bucket.weight) return bucket.eligible[Math.floor(within * bucket.eligible.length)];
      ticket -= bucket.weight;
    }
    return null;
  }

  function begin(run, random = Math.random) {
    if (run.current || run.history.length >= roundCount) return null;
    const anchor = anchors.get(run.history.length);
    const lane = random();
    const inside = random();
    const learned = anchor ?? choose(choicesFor(run.history, "learned"), lane, inside);
    const equal = anchor ?? choose(choicesFor(run.history, "equal"), lane, inside);
    const id = run.mode === "learned" ? learned : equal;
    if (!id) return null;
    return {
      id, frame: random() < .5 ? 0 : 1, mask: 0, mode: run.mode, learned, equal, fixed: Boolean(anchor),
      liked: false, watched: false, commentOpens: 0, commentLikes: [], shared: false, skippedShare: false,
      answer: null, reflected: null, times: 0
    };
  }

  const complete = entry => entry?.mask === 7;
  const canMoveOn = entry => complete(entry) && (entry.id !== "classroom" || entry.answer !== null);
  const validTime = value => Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  const validInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const exists = id => typeof id === "string" && Object.prototype.hasOwnProperty.call(byId,id);

  function normalizeEntry(entry) {
    if (!entry || !exists(entry.id) || !exists(entry.learned) || !exists(entry.equal) || !validInteger(entry.mask, 0, 7)) return null;
    return {
      id: entry.id, frame: entry.frame === 1 ? 1 : 0, mask: entry.mask,
      mode: entry.mode === "equal" ? "equal" : "learned", learned: entry.learned, equal: entry.equal, fixed: entry.fixed === true,
      liked: entry.liked === true, watched: entry.watched === true, commentOpens: validTime(entry.commentOpens),
      commentLikes: [...new Set(Array.isArray(entry.commentLikes)
        ? entry.commentLikes.filter(i => validInteger(i, 0, byId[entry.id].comments.length - 1)) : [])],
      shared: entry.shared === true, skippedShare: entry.skippedShare === true,
      answer: validInteger(entry.answer, -1, firstOptions.length - 1) ? entry.answer : null,
      reflected: validInteger(entry.reflected, 0, reflectionOptions.length - 1) ? entry.reflected : null,
      times: validTime(entry.times)
    };
  }

  function restore(text) {
    try {
      const raw = JSON.parse(text);
      if (raw?.schema !== 1 || !Array.isArray(raw.history) || raw.history.length > roundCount) return defaultRun();
      const history = raw.history.map(normalizeEntry);
      if (!history.every(canMoveOn) || new Set(history.map(entry => entry.id)).size !== history.length) return defaultRun();
      const current = history.length < roundCount ? normalizeEntry(raw.current) : null;
      return {
        schema: 1,
        mode: raw.mode === "equal" && (history.some(entry => entry.id === "classroom") || (current?.id === "classroom" && current.answer !== null)) ? "equal" : "learned",
        audio: raw.audio === true,
        history,
        current: history.some(entry => entry.id === current?.id) ? null : current
      };
    } catch { return defaultRun(); }
  }

  function summaries(history) {
    const buckets = categories.map(category => ({ ...category, count: 0, ms: 0, added: 0 }));
    for (const entry of history) {
      const summary = buckets.find(item => item.key === getCategory(entry.id));
      summary.count += 1;
      summary.ms += entry.times;
      summary.added += feedback(entry);
    }
    return {
      buckets, liked: history.filter(entry => entry.liked).length, watched: history.filter(entry => entry.watched).length,
      shared: history.filter(entry => entry.shared).length, commentOpens: history.reduce((sum, entry) => sum + entry.commentOpens, 0),
      commentLikes: history.reduce((sum, entry) => sum + entry.commentLikes.length, 0)
    };
  }

  return {
    posts, byId, roundCount, anchors, categories, points, focus, extra, firstOptions, classContext, prompts, reflectionOptions,
    getCategory, categoryLabel, headline, defaultRun, restore, feedback, choicesFor, choose, begin, complete, canMoveOn, summaries
  };
})();
