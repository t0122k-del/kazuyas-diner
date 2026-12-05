'use strict';

const sampleData = {
  "stores": [
    {
      "id": "s1",
      "name": "大成軒",
      "genre": "chinese",
      "desc": "いつもの町中華、気取らず旨い。"
    },
    {
      "id": "s2",
      "name": "BISTRO MONK",
      "genre": "bistro",
      "desc": "小さな街角の洋食ビストロ"
    },
    {
      "id": "s3",
      "name": "喫茶ひだまり",
      "genre": "cafe",
      "desc": "休日に寄りたい、やさしいカフェ"
    }
  ],
  "recipes": [
    {
      "id": "r1",
      "name": "自家製ハンバーグ",
      "category": "main",
      "emoji": "🍖",
      "minutes": "35分",
      "ingredients": [
        {
          "id": "i1",
          "name": "合いびき肉",
          "qty": "300g"
        },
        {
          "id": "i2",
          "name": "玉ねぎ",
          "qty": "1個"
        },
        {
          "id": "i3",
          "name": "パン粉",
          "qty": "手のひら半分"
        },
        {
          "id": "i4",
          "name": "醤油",
          "qty": "フライパン1周"
        }
      ],
      "steps": "玉ねぎを炒めて冷ます。肉と混ぜて成形し、火を通す。",
      "notes": "ソースを変えて楽しむ。",
      "stores": [
        "s2",
        "s3"
      ]
    },
    {
      "id": "r2",
      "name": "デミグラスソース",
      "category": "sauce",
      "emoji": "🥣",
      "minutes": "10分",
      "ingredients": [
        {
          "id": "i5",
          "name": "ケチャップ",
          "qty": "大さじ2"
        },
        {
          "id": "i6",
          "name": "ウスターソース",
          "qty": "大さじ2"
        }
      ],
      "steps": "肉汁が残るフライパンで煮詰める。",
      "notes": "",
      "stores": []
    },
    {
      "id": "r3",
      "name": "フレンチドレッシング",
      "category": "sauce",
      "emoji": "🫙",
      "minutes": "3分",
      "ingredients": [
        {
          "id": "i7",
          "name": "オリーブオイル",
          "qty": "ひと回し"
        },
        {
          "id": "i8",
          "name": "酢",
          "qty": "2秒くらい"
        },
        {
          "id": "i9",
          "name": "塩",
          "qty": "ひとつまみ"
        }
      ],
      "steps": "混ぜ合わせる。",
      "notes": "",
      "stores": []
    },
    {
      "id": "r4",
      "name": "グリーンサラダ",
      "category": "main",
      "emoji": "🥗",
      "minutes": "5分",
      "ingredients": [
        {
          "id": "i10",
          "name": "レタス",
          "qty": "半玉"
        },
        {
          "id": "i11",
          "name": "トマト",
          "qty": "1個"
        }
      ],
      "steps": "野菜を洗って盛り付ける。",
      "notes": "",
      "stores": [
        "s3"
      ]
    },
    {
      "id": "r5",
      "name": "オニオンスープ",
      "category": "main",
      "emoji": "🧅",
      "minutes": "25分",
      "ingredients": [
        {
          "id": "i12",
          "name": "玉ねぎ",
          "qty": "2個"
        },
        {
          "id": "i13",
          "name": "コンソメ",
          "qty": "1個"
        }
      ],
      "steps": "玉ねぎを炒め、スープで煮る。",
      "notes": "",
      "stores": [
        "s2",
        "s3"
      ]
    },
    {
      "id": "r6",
      "name": "焼き餃子",
      "category": "main",
      "emoji": "🥟",
      "minutes": "30分",
      "ingredients": [
        {
          "id": "i14",
          "name": "ひき肉",
          "qty": "200g"
        },
        {
          "id": "i15",
          "name": "餃子の皮",
          "qty": "20枚"
        },
        {
          "id": "i16",
          "name": "キャベツ",
          "qty": "ざく切り2掴み"
        }
      ],
      "steps": "材料を混ぜて包み、焼く。",
      "notes": "",
      "stores": [
        "s1"
      ]
    },
    {
      "id": "r7",
      "name": "炒飯",
      "category": "main",
      "emoji": "🍚",
      "minutes": "15分",
      "ingredients": [
        {
          "id": "i17",
          "name": "ご飯",
          "qty": "茶碗2杯"
        },
        {
          "id": "i18",
          "name": "卵",
          "qty": "2個"
        },
        {
          "id": "i19",
          "name": "醤油",
          "qty": "鍋肌ひと回し"
        }
      ],
      "steps": "強火で手早く炒める。",
      "notes": "",
      "stores": [
        "s1"
      ]
    }
  ],
  "order": [
    {
      "recipeId": "r1",
      "sauceId": "r2",
      "excluded": []
    },
    {
      "recipeId": "r5",
      "sauceId": "",
      "excluded": []
    },
    {
      "recipeId": "r4",
      "sauceId": "r3",
      "excluded": []
    }
  ]
};

const sampleRestaurantAdditions = [
  {
    "store": {
      "id": "sample-washoku",
      "name": "小料理 こまち",
      "genre": "washoku",
      "desc": "焼き魚や出汁のきいた一品を、落ち着いた和の食卓で。"
    },
    "recipe": {
      "id": "sample-washoku-dish",
      "name": "鮭の塩焼き",
      "category": "main",
      "minutes": "15分",
      "ingredients": [
        {
          "id": "sample-washoku-1",
          "name": "生鮭",
          "qty": "2切れ"
        },
        {
          "id": "sample-washoku-2",
          "name": "塩",
          "qty": "少々"
        },
        {
          "id": "sample-washoku-3",
          "name": "大根",
          "qty": "5cm"
        },
        {
          "id": "sample-washoku-4",
          "name": "レモン",
          "qty": "1/4個"
        }
      ],
      "steps": "鮭に塩を振り、出た水分を拭く。\nグリルで両面をこんがり焼き、中まで火を通す。\n大根おろしとくし切りのレモンを添える。",
      "notes": "",
      "stores": [
        "sample-washoku"
      ]
    },
    "photo": "grilled-salmon"
  },
  {
    "store": {
      "id": "sample-izakaya",
      "name": "酒場 ひぐれ",
      "genre": "izakaya",
      "desc": "赤提灯の下で、焼きたての串と気取らないつまみ。"
    },
    "recipe": {
      "id": "sample-izakaya-dish",
      "name": "ねぎま串",
      "category": "main",
      "minutes": "25分",
      "ingredients": [
        {
          "id": "sample-izakaya-1",
          "name": "鶏もも肉",
          "qty": "250g"
        },
        {
          "id": "sample-izakaya-2",
          "name": "長ねぎ",
          "qty": "1本"
        },
        {
          "id": "sample-izakaya-3",
          "name": "塩",
          "qty": "ひとつまみ"
        },
        {
          "id": "sample-izakaya-4",
          "name": "油",
          "qty": "1周"
        }
      ],
      "steps": "鶏肉と長ねぎを一口大に切り、交互に串に刺す。\n薄く油を引いたフライパンで両面を焼き、鶏肉の中心まで火を通す。\n焼き上がりに塩を振る。",
      "notes": "",
      "stores": [
        "sample-izakaya"
      ]
    },
    "photo": "yakitori"
  },
  {
    "store": {
      "id": "sample-teppan",
      "name": "鉄板焼き 燈",
      "genre": "teppan",
      "desc": "カウンター越しに鉄板を眺める、香ばしい肉と野菜の店。"
    },
    "recipe": {
      "id": "sample-teppan-dish",
      "name": "牛ステーキの鉄板焼き",
      "category": "main",
      "minutes": "20分",
      "ingredients": [
        {
          "id": "sample-teppan-1",
          "name": "牛ステーキ肉",
          "qty": "250g"
        },
        {
          "id": "sample-teppan-2",
          "name": "にんにく",
          "qty": "1片"
        },
        {
          "id": "sample-teppan-3",
          "name": "パプリカ",
          "qty": "1/2個"
        },
        {
          "id": "sample-teppan-4",
          "name": "塩",
          "qty": "少々"
        },
        {
          "id": "sample-teppan-5",
          "name": "油",
          "qty": "1周"
        }
      ],
      "steps": "肉の表面の水分を拭いて塩を振る。\n鉄板または厚手のフライパンで、にんにくとパプリカを焼く。\n牛肉を両面から焼き、休ませてから切り分ける。",
      "notes": "",
      "stores": [
        "sample-teppan"
      ]
    },
    "photo": "teppan-steak"
  },
  {
    "store": {
      "id": "sample-ethnic",
      "name": "ソイ・キッチン",
      "genre": "ethnic",
      "desc": "ハーブとスパイスが香る、街角のエスニック食堂。"
    },
    "recipe": {
      "id": "sample-ethnic-dish",
      "name": "ガパオライス",
      "category": "main",
      "minutes": "20分",
      "ingredients": [
        {
          "id": "sample-ethnic-1",
          "name": "鶏ひき肉",
          "qty": "200g"
        },
        {
          "id": "sample-ethnic-2",
          "name": "バジル",
          "qty": "ひとつかみ"
        },
        {
          "id": "sample-ethnic-3",
          "name": "にんにく",
          "qty": "1片"
        },
        {
          "id": "sample-ethnic-4",
          "name": "ナンプラー",
          "qty": "大さじ1"
        },
        {
          "id": "sample-ethnic-5",
          "name": "卵",
          "qty": "1個"
        },
        {
          "id": "sample-ethnic-6",
          "name": "ご飯",
          "qty": "1杯"
        }
      ],
      "steps": "にんにくと鶏ひき肉を炒め、肉に火が通ったらナンプラーとバジルを加える。\n目玉焼きを焼く。\nご飯に炒めた肉と目玉焼きを盛り付ける。",
      "notes": "",
      "stores": [
        "sample-ethnic"
      ]
    },
    "photo": "gapao"
  },
  {
    "store": {
      "id": "sample-yoshoku",
      "name": "洋食堂 キッチン日和",
      "genre": "yoshoku",
      "desc": "オムライスと定番の洋食を楽しむ、昔ながらの食堂。"
    },
    "recipe": {
      "id": "sample-yoshoku-dish",
      "name": "昔ながらのオムライス",
      "category": "main",
      "minutes": "20分",
      "ingredients": [
        {
          "id": "sample-yoshoku-1",
          "name": "ご飯",
          "qty": "1杯"
        },
        {
          "id": "sample-yoshoku-2",
          "name": "鶏もも肉",
          "qty": "80g"
        },
        {
          "id": "sample-yoshoku-3",
          "name": "玉ねぎ",
          "qty": "1/4個"
        },
        {
          "id": "sample-yoshoku-4",
          "name": "卵",
          "qty": "2個"
        },
        {
          "id": "sample-yoshoku-5",
          "name": "ケチャップ",
          "qty": "大さじ2"
        },
        {
          "id": "sample-yoshoku-6",
          "name": "バター",
          "qty": "10g"
        }
      ],
      "steps": "刻んだ玉ねぎと鶏肉を炒め、鶏肉に火が通ったらご飯とケチャップを加える。\n別のフライパンにバターを溶かし、溶き卵を焼く。\nケチャップライスを包み、好みでケチャップをかける。",
      "notes": "",
      "stores": [
        "sample-yoshoku"
      ]
    },
    "photo": "omurice"
  }
];
