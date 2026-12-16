// Words for /info v2 (미디어관 11층). Ordinary building-homepage text; nothing odd on its own.
// v1 aquarium wording is kept in the branch history. b3.js reads this file.
export const COPY = {
  "ticker": [
    "12월 한 달간 9층 영상 스튜디오 조명 교체 공사로 이용할 수 없어요.",
    "매주 토요일 오후 2시, 1층 로비에서 시설 안내 설명회가 열려요!",
    "관내 음식물 반입과 플래시 촬영을 삼가 주세요.",
    "일행과 떨어지셨다면 그 자리에서 기다리지 마시고 1층 안내 데스크로 와 주세요."
  ],
  // the visible layer: one access line near the top, a caption on the CAM screen, the duty log at the bottom
  "log": {
    "line": "오늘 입장 {n}번째 · {tail}",
    "in": "접속 {t}",
    "in_named": "{name} 입장 {t}",
    "out": "퇴실 기록: 없음",
    "out_named": "{name} 퇴실 기록: 없음",
    "cap": "{name} 입장 {t}",
    "base": 12,
    "exit_after": 30000
  },
  "duty": {
    "title": "근무 일지",
    "head": "11F-B 야간 관찰 · 2003.03.27",
    "rows": [
      ["21:07", "11F-B 복도 이상 없음"],
      ["21:40", "11F-B 복도 이상 없음"],
      ["21:41", "이상 없음"],
      ["21:41", "접속자 1명, 퇴실 2건"]
    ]
  },
  "cap_note": "관람객 대기번호 0",
  "tank_msg": "녹화된 화면이에요. 손 따라오기는 전시장에서 보세요^^",
  "rules": [
    "관내에서는 사진 플래시를 꺼 주세요. 장비가 놀랄 수 있어요.",
    "밤에는 엘리베이터에서 11층 버튼을 누르지 마세요. 11층 사무실은 저녁 7시에 문을 닫아요.",
    "이용 시간은 꼭 지켜 주세요. 건물도 쉬어야 해요~!",
    "이용 시간 이후에 관람객이 있을 리 없으니, 카메라에 사람이 잡힌다면 꼭 무시해주세요^^"
  ],
  "guestbook_seed": [
    {
      "who": "민지맘",
      "when": "2003.03.15",
      "msg": "주말에 아이랑 다녀왔어요! 1층 로비 뽑기에서 캡슐이 나와서 아이가 너무 신기해했어요^^"
    },
    {
      "who": "초4준호",
      "when": "2003.03.19",
      "msg": "뽑기 돌리니까 불이 깜빡했어요!! 다음에 또 와서 다 뽑아볼래요!"
    },
    {
      "who": "수연",
      "when": "2003.03.24",
      "msg": "밤에 카메라로 들어와 봤는데 복도 끝에 아직 누가 서 있더라구요? 직원분이신가 봐요^^"
    }
  ],
  "guestbook_reply": "{name}님, 방문해 주셔서 감사해요^^ 입장 시각 {t} 기록되었어요!",
  "guestbook_11": "{name}님, 11층에는 사무실만 있습니다^^",
  "guestbook_blank": "이름 없이 입장 {t} 기록되었어요^^",
  "guestbook_old": "어항에 손대니까 따라왓어요!! 나도 여기 오래 잇고십다",
  "dialogs": {
    "right_click": "죄송해요^^ 미디어관 사진과 자료는 소중히 보관 중이라 오른쪽 버튼은 사용하실 수 없어요.",
    "away": "다시 오셨네요^^ 자리 비움 {mmss}, 퇴실 기록은 없어요.",
    "idle_q": "잠시 멈춰 계시네요! 미디어관 카메라 보기를 계속 이어가실 건가요?",
    "idle_no": "퇴실 기록이 아직 없어요^^ 천천히 보고 가셔요.",
    "shake": "카메라가 흔들리면 화면이 놀라요! 기기는 두드리지 말고 가만히 손만 대어 주세요^^",
    "closed": "지금은 이용 시간이 아니에요. 그래도 들어와 계신 분은 마지막까지 천천히 보고 가셔도 좋아요^^"
  },
  "closing": {
    "title": "편안한 밤 되세요",
    "line": "오늘 퇴실 기록이 없는 분은 1명이에요. 내일도 같은 자리에서 기다릴게요^^",
    "stay": "오늘 미디어관에 {t} 동안 머물러 주셨어요. 다음에도 꼭 다시 놀러 오세요!"
  },
  "tour": [
    { "cam": "CAM 02", "place": "11F-B 복도", "img": "cam02", "sign": "오늘 이용이 끝났습니다" },
    { "cam": "CAM 09", "place": "11F-F 전시 복도", "img": "cam09", "sign": "출구는 왼쪽입니다" },
    { "cam": "CAM 07", "place": "비상계단", "img": "cam07", "sign": "관계자 외 출입금지" }
  ],
  "cams": [
    { "id": "cam01", "code": "CAM 03", "floor": "11F-C", "place": "어항", "off": "img/cam/cam03.jpg", "on": "img/cam/cam03_on.jpg", "state": "재실 0", "note": "어항 카메라, 누르거나 올리면 어항 조명이 켜져요", "fish": true },
    { "id": "cam02", "code": "CAM 06", "floor": "1F", "place": "로비 뽑기", "off": "img/cam/cam06.jpg", "on": "img/cam/cam06_on.jpg", "state": "캡슐 10", "note": "1층 로비 뽑기, 전시장에서 직접 돌려 보세요", "fish": false },
    { "id": "cam04", "code": "CAM 02", "floor": "11F-B", "place": "복도", "off": "img/cam/cam02.jpg", "on": "img/cam/cam02.jpg", "state": "이용 종료", "note": "복도, 오늘 이용은 21시에 끝났어요", "fish": false },
    { "id": "cam05", "code": "CAM 05", "floor": "11F-E", "place": "스튜디오", "off": "img/cam/cam05.jpg", "on": "img/cam/cam05.jpg", "state": "소등", "note": "스튜디오, 조명은 내일 아침 9시에 켜져요", "fish": false }
  ],
  "care": [
    "오늘도 미디어관을 이용해 주셔서 감사합니다.",
    "야간 순찰은 하루에 두 번 있습니다.",
    "11층에는 카메라에 나오는 방이 없습니다. 밤에는 엘리베이터에서 11을 누르지 마십시오.",
    "복도에서 마주친 분이 관계자인지 확인되지 않으면 그 자리에서 기다리지 마십시오.",
    "이제 건물이 당신을 알아봅니다. 이용해 주셔서 감사합니다."
  ]
};
