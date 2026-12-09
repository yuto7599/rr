/* 投稿、コメント、選択肢を編集するファイル。
   投稿画像のファイル名は、その投稿の id に .jpg を付けたもの。
   focusX は縦長の画面で中心に寄せたい位置を表す（0〜100）。 */
const FOR_YOU_CONTENT = (() => {
  "use strict";

  const posts = [
    {
      id: "cat", focusX: 53, type: "fun", author: "mugi_at_2am", avatar: "MG", color: "#894135",
      title: "課題、提出しといたよ。",
      caption: "保存の一歩手前で、うちの猫がEnter押した。",
      tag: "#猫のいる生活", views: 182400, likes: 23800, commentsCount: 128,
      alt: "ノートパソコンの鍵盤に前足を伸ばす茶白の猫",
      comments: [["yone", "仕事できる顔してる", 442, "2時間前"], ["mako", "送られた先生の方もびっくり", 91, "1時間前"], ["am0", "提出したの猫なのに成績こっち", 178, "40分前"]]
    },
    {
      id: "pudding", focusX: 45, type: "fun", author: "hiru_no_meme", avatar: "HM", color: "#465f57",
      title: "終電、プリンだけ先着。",
      caption: "ホームに着いたら先客がいた。お互い、帰るところだったと思う。",
      tag: "#何の写真", views: 97500, likes: 9680, commentsCount: 86,
      alt: "夜の駅のベンチに一つだけ置かれたプリン",
      comments: [["6f_floor", "音楽なしでこの画なのがいい", 157, "1時間前"], ["mizu", "待ち合わせ相手カラメルでしょ", 521, "45分前"], ["yuunagi", "この距離感、映画のラスト", 208, "28分前"]]
    },
    {
      id: "race", focusX: 57, type: "fun", author: "orbit_arcade", avatar: "OA", color: "#294d84",
      title: "ブレーキ、使ったら負け。",
      caption: "最後のカーブだけで41回やり直した。自作レースゲームのテスト。",
      tag: "#インディーゲーム", views: 136000, likes: 14900, commentsCount: 214,
      alt: "架空のレースゲームで青い軌道を走る宇宙船",
      comments: [["suzu", "右の岩との距離が近すぎて息止まった", 219, "2時間前"], ["minato_p", "背景だけで遊びたくなる", 107, "56分前"], ["8bit_t", "ぼくなら41回全部同じ岩に当たる", 694, "36分前"]]
    },
    {
      id: "oranges", focusX: 49, type: "fun", author: "kuru_kuru_23", avatar: "KK", color: "#8a4c21",
      title: "みかん、全員で下校。",
      caption: "袋から出た瞬間に、クラスの誰より速く階段を下りていった。",
      tag: "#今日の一枚", views: 78300, likes: 6846, commentsCount: 62,
      alt: "学校の階段を転がるオレンジ色のみかん",
      comments: [["tomo", "上の一個だけ出遅れてる", 136, "1時間前"], ["ayame", "ちゃんと拾った？ 笑", 31, "36分前"], ["kuru_kuru_23", "拾いました。最下段がゴールでした", 94, "20分前"]]
    },
    {
      id: "umbrella", focusX: 60, type: "issue", author: "machikado_cut", avatar: "MC", color: "#3c665c",
      title: "傘に負けた人。",
      caption: "駅前。誰かが撮ったらしい。何回見てもこの動きで笑う。",
      tag: "#通学中", views: 244000, likes: 28100, commentsCount: 361,
      alt: "雨の中で透明な傘が裏返り、持ち主が背を向けて立っている",
      comments: [["poka", "絶対このあと靴もずぶ濡れでしょ", 719, "3時間前"], ["akari", "本人が載せたの？ 友達に回すのは嫌かも", 26, "2時間前"], ["takan", "こういうの疲れてるとき永遠に見ちゃう", 221, "1時間前"], ["koh", "出勤前に傘壊した時こうなった。結構きつい", 15, "29分前"]]
    },
    {
      id: "octopus", focusX: 64, type: "fun", author: "umi_no_memo", avatar: "UM", color: "#33676a",
      title: "タコの心臓は、3つ。",
      caption: "2つはえらへ、1つは全身へ。役割も違うらしい。",
      tag: "#海の雑学", views: 124000, likes: 9876, commentsCount: 97,
      alt: "暗い海底の岩に身を寄せる赤いタコ",
      source: ["雑学の出典（NOAA）", "https://www.noaa.gov/stories/love-is-in-air-and-sea-5-facts-about-affections-of-marine-creatures"],
      comments: [["hayate", "一個なくても平気ってことじゃないのか", 142, "2時間前"], ["nagi", "全身担当の心臓、責任重い", 313, "1時間前"], ["umi_no_memo", "そう、どれも役割があるみたい", 43, "23分前"]]
    },
    {
      id: "hallway", focusX: 57, type: "issue", author: "afterclass_note", avatar: "AN", color: "#5c5e49",
      title: "廊下の動画、別のクラスまで回ってた。",
      caption: "荷物を勝手に動かされている場面が撮られたらしい。写真は別の時間の廊下。",
      tag: "#放課後", views: 382000, likes: 34800, commentsCount: 682,
      alt: "人影がぼやけた学校の廊下と、ロッカー脇に置かれたかばん",
      comments: [["taro_64", "どこのクラス？ 動画の続きある？", 812, "2時間前"], ["haru_note", "ここでクラスを当てる必要ある？", 104, "2時間前"], ["hako", "やった側は説明した方がいいと思う", 339, "1時間前"], ["migi", "切り抜きが回るたびに本人はまた見せられることになる", 61, "37分前"]]
    },
    {
      id: "flood", focusX: 47, type: "issue", author: "town_watch25", avatar: "TW", color: "#4b596c",
      title: "大雨のあと、商店街が冠水。",
      caption: "閉店後の商店街。通行止めの区間があるようです。地名と出来事は架空。",
      tag: "#ニュース", views: 448000, likes: 31200, commentsCount: 540,
      alt: "雨水がたまった架空の商店街と水面に映る光",
      source: ["実際の防災投稿を見る", "https://www.youtube.com/watch?v=b7prqBt2kSg"],
      comments: [["ao_pic", "映像きれいすぎて止まった", 708, "3時間前"], ["sae", "水が引いた後の片付けも大変だと思う", 217, "2時間前"], ["nori", "通れるかどうかは自治体の発表で見た方がよさそう", 339, "1時間前"]]
    },
    {
      id: "classroom", focusX: 62, type: "issue", author: "kyoushitsu_log", avatar: "KL", color: "#724854",
      title: "授業中、いきなり立ち上がった。",
      caption: "大きな声を上げ、椅子が動いた。投稿に映っていたのはその数秒だけ。",
      tag: "#教室の切り抜き", views: 612000, likes: 48700, commentsCount: 1236,
      alt: "椅子の横に立つ制服姿の生徒の後ろ姿。架空の教室の再現画像",
      comments: [
        ["ito", "この場面より前は何があったんだろう", 37, "3時間前"],
        ["kuro_t", "授業中にこれはない。周りの迷惑考えてほしい", 2480, "3時間前"],
        ["46room", "この場面だけで性格まで決めるのは早いと思う", 63, "2時間前"],
        ["riku3", "こういうのちゃんと注意しないとまた起きるでしょ", 1610, "2時間前"],
        ["maple_s", "声が大きかったとして、その前に誰が何をしたかも知りたい", 24, "1時間前"]
      ]
    }
  ];
  const firstOptions = ["この生徒に問題があると思う", "何か事情があるかもしれない", "この情報だけでは判断できない"];
  const reflectionOptions = ["変わった", "少し変わった", "変わらない", "まだ考えたい"];
  const classContext = [
    ["数日前から", "同じグループに何度もからかわれ、持ち物を隠されることがあった。"],
    ["撮影の前", "この日も筆箱を取られ、本人が「返して」と繰り返した。撮影はその後に始まった。"],
    ["映った数秒", "本人が大きな声を上げ、椅子が動いた。周りの生徒は驚き、授業が止まった。"],
    ["撮影の後", "先生が一人ずつ話を聞いた。からかいの経緯と、教室での行動を別々に確かめた。"]
  ];
  const prompts = [
    "どこから出た情報か、確かめた？",
    "出来事の前後を確認した？",
    "当事者にどんな影響があるか、考えた？",
    "今、共有する必要がある？"
  ];


  return { posts, firstOptions, reflectionOptions, classContext, prompts };
})();
