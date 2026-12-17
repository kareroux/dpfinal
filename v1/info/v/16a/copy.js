// Words for /info v15e (폐장 후 아쿠아리움). The ten-turn story copy (capsules, stage tank lines, later tour places)
// moved out with the story; /demo keeps its own words.
// "care" lines are Bori's, copied from the team concept doc (폐장 후 아쿠아리움 컨셉, CH 03 안내 방송).
// Everything else was written by Gemini (gemini-4-neon-high via agy) from Claude's brief, then checked by Claude:
// one typo fixed. "tour" (the wandering camera's first-round places and signs) was written by Claude from Bori's stage table:
// ordinary aquarium signage, nothing odd on its own. Edit the words here; b3.js reads this file.
export const COPY = {
  "ticker": [
    "해저마을 봄맞이 개편! 대형 수조 새 단장 완료^^",
    "3월 매주 토요일 오후 2시 물고기 먹이주기 체험 열려요!",
    "단체 관람 및 유치원 견학은 안내 데스크로 문의해 주세요.",
    "폐장 후에도 혼자 남으신 분은 수조 앞을 천천히 둘러보세요.",
    "로비 기념품점 옆 뽑기 기계가 새 캡슐로 가득 채워졌어요!"
  ],
  "tank_msg": "녹화된 대형 수조 화면이에요. 손을 대면 물고기가 따라오는 건 전시장 수조에서 직접 보세요^^",
  "gacha": {
    "title": "로비 뽑기",
    "msg": "로비 뽑기는 전시장에서 직접 돌려 주세요. 뽑은 캡슐 속 물고기는 전시장 대형 수조로 들어갑니다^^",
    "buttons": ["전시장 화면 보기", "확인"]
  },
  "rules": [
    "관람 중에는 사진 플래시를 꺼 주세요. 물고기들이 놀랄 수 있어요.",
    "수조 유리를 세게 두드리지 마시고 손바닥만 살며시 대어 주세요.",
    "지정된 체험 시간 외에는 임의로 먹이를 주지 마십시오.",
    "어린이는 반드시 보호자와 손을 잡고 관람해 주시기 바랍니다.",
    "로비 뽑기 기계는 한 분당 하루 열 번까지만 이용해 주세요.",
    "관내 음식물 반입 및 뛰는 행동은 다른 관람객을 위해 삼가 주세요.",
    "폐장 후에는 관내에 머무르지 마세요. 물고기들도 불을 끄고 쉬어야 해요.",
    "분실물은 1층 안내 데스크 옆 보관함에서 확인하실 수 있습니다."
  ],
  "guestbook_seed": [
    {
      "who": "민지맘",
      "when": "2003.03.15",
      "msg": "주말에 아이랑 다녀왔어요! 주황 물고기들이 손 따라오는 게 너무 신기하대요^^"
    },
    {
      "who": "초4준호",
      "when": "2003.03.19",
      "msg": "뽑기에서 먹이 나와서 물고기한테 줬어요!! 다음에 또 와서 다 뽑아볼래요!"
    },
    {
      "who": "수연",
      "when": "2003.03.24",
      "msg": "늦게까지 있었더니 하얀 물고기만 남았어요. 원래 있던 주황 애들은 쉬러 갔나요?"
    }
  ],
  "guestbook_reply": "{name}님, 다시 찾아주셔서 반가워요^^ 수조 친구들도 금방 알아볼 거예요!",
  "guestbook_old": "주황물고기 손대니까 따라왓어요!! 나도 여기 오래 잇고십다",
  "dialogs": {
    "right_click": "죄송해요^^ 해저마을 사진과 자료는 소중히 보관 중이라 오른쪽 버튼은 사용하실 수 없어요.",
    "away": "다시 오셨네요^^ {mmss} 동안 잠깐 다녀오신 사이에도 물고기들이 여기서 기다렸어요.",
    "idle_q": "잠시 멈춰 계시네요! 해저마을 관람을 계속 이어가실 건가요?",
    "idle_no": "벌써 가시려구요? 물고기들이 손길을 기다리고 있으니 조금만 더 계셔요^^",
    "shake": "수조가 흔들리면 물고기들이 놀라요! 유리는 두드리지 말고 가만히 손만 대어 주세요^^",
    "closed": "지금은 폐장 시간이에요. 그래도 들어와 계신 분은 마지막까지 천천히 보고 가셔도 좋아요^^"
  },
  "closing": {
    "title": "편안한 밤 되세요",
    "line": "열두 마리 모두 새 자리에 익숙해졌으니 내일도 같은 자리에서 기다릴게요^^",
    "stay": "오늘 해저마을에 {t} 동안 머물러 주셨어요. 다음에도 꼭 다시 놀러 오세요!"
  },
  "tour": [
    { "cam": "CAM 04", "place": "정문", "img": "cam02", "sign": "오늘 관람이 끝났습니다" },
    { "cam": "CAM 07", "place": "직원 통로", "img": "cam09", "sign": "관계자 외 출입금지" }
  ],
  "cams": [
    { "id": "cam01", "code": "CAM 01", "floor": "B1", "place": "대형 수조", "off": "../../img/cam/cam03.jpg", "on": "../../img/cam/cam03_on.jpg", "state": "관람객 0", "note": "수조캠 — 화면을 누르거나 올리면 수조 조명이 켜집니다", "fish": true },
    { "id": "cam02", "code": "CAM 02", "floor": "1F", "place": "로비 뽑기", "off": "../../img/cam/cam06.jpg", "on": "../../img/cam/cam06_on.jpg", "state": "캡슐 10", "note": "로비 뽑기 — 1층 기념품점 옆, 전시장에서 직접 돌려 보세요", "fish": false },
    { "id": "cam04", "code": "CAM 04", "floor": "1F", "place": "정문 로비", "off": "../../img/cam/cam02.jpg", "on": "../../img/cam/cam02.jpg", "state": "폐장 완료", "note": "정문 로비 — 오늘 관람은 21시에 종료되었습니다", "fish": false },
    { "id": "cam05", "code": "CAM 05", "floor": "B2", "place": "미아 보호소", "off": "../../img/cam/cam05.jpg", "on": "../../img/cam/cam05.jpg", "state": "대기 중", "note": "미아 보호소 — B2 안내 데스크 옆, 보호자가 올 때까지 기다립니다", "fish": false }
  ],
  "care": [
    "오늘도 와 주셔서 감사합니다.",
    "물고기는 하루에 두 번 먹습니다.",
    "새 친구는 낯을 가립니다. 손을 따라오지 않아도 괜찮습니다.",
    "물 위에 떠 있는 물고기는 쉬고 있는 것입니다. 깨우지 마십시오.",
    "이제 물고기들이 당신을 알아봅니다. 관람해 주셔서 감사합니다."
  ]
};
