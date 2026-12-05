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
