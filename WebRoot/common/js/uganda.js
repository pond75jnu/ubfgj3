(() => {
  "use strict";
  const root = document.querySelector("#uganda"),
    sw = document.querySelector("#ugSwitch");
  if (!root) return;
  const kind = root.dataset.kind,
    body = document.querySelector("#ugBody");
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const won = (v) => BigInt(v).toLocaleString("ko-KR") + "원";
  const missionName = (x) => "제" + x.mission_no + "차 " + x.mission_name;
  const label = (x) => missionName(x) + " (" + x.start_date.slice(0, 4) + ")";
  const active = (d) => d.missions.find((x) => x.is_active);
  const api = (k, m) => "/uganda/api.ashx?kind=" + k + "&m=" + m;
  let data,
    m,
    selected,
    busy = false,
    dirty = false,
    pending,
    tab = location.hash === "#money",
    cancelled = false;
  const options = (rows, value) =>
    rows
      .map(
        ([id, t]) =>
          '<option value="' +
          esc(id) +
          '" ' +
          (String(id) === String(value) ? "selected" : "") +
          ">" +
          esc(t) +
          "</option>",
      )
      .join("");
  const missions = (rows, id) =>
    options(
      rows.map((x) => [
        x.seq,
        (x.is_active ? "[사용] " : "") +
          missionName(x) +
          " · " +
          x.start_date +
          " ~ " +
          x.end_date,
      ]),
      id,
    );
  const btn = (action, t, id = "", style = "") =>
    '<button type="button" class="site-button ' +
    (style ||
      (action === "delete" ? "site-button-danger" : "site-button-secondary")) +
    '" data-action="' +
    action +
    '" data-id="' +
    id +
    '">' +
    t +
    "</button>";
  const table = (head, rows) =>
    '<div class="ug-scroll overflow-x-auto border border-hairline bg-white"><table><thead><tr>' +
    head.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
      )
      .join("") +
    (rows.length || (kind === "registration" && !cancelled)
      ? ""
      : '<tr><td class="ug-empty" colspan="' +
        head.length +
        '">등록된 자료가 없습니다.</td></tr>') +
    "</tbody></table></div>";
  const fileLink = (x) =>
    x.filename
      ? '<a href="' +
        api(kind, kind === "mission" ? x.seq : m) +
        "&id=" +
        x.seq +
        '">' +
        esc(x.filename) +
        "</a>"
      : "—";
  const canLeave = () => !dirty || confirm("저장하지 않은 변경을 버릴까요?");
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  async function request(url, opts) {
    const r = await fetch(url, opts);
    const j = await r.json();
    if (!r.ok)
      throw Error(j.error || "접근 권한 또는 로그인 상태를 확인하세요.");
    return j;
  }
  async function save(k, id, d, p, file, drafts) {
    if (busy) return;
    const current = k === "items" ? null : active(d);
    p.active = current?.v || "";
    if (p.reason?.length > 200 || p.rows?.some((r) => r.why?.length > 200))
      return alert("사유는 200자 이하로 입력하세요.");
    if (id && id !== current?.seq && p.op !== "switch") {
      if (
        !confirm(
          label(d.missions.find((x) => x.seq === id)) +
            " · 사용 중이 아닌 차수입니다. 변경할까요?",
        )
      )
        return;
      p.confirm = 1;
    }
    const str = JSON.stringify(p);
    const key =
      api(k, id) + str + (file?.name || "") + (file?.lastModified || "");
    if (!pending || pending.key !== key)
      pending = {
        key,
        id: crypto.randomUUID
          ? crypto.randomUUID()
          : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
              const n = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
              return (c === "x" ? n : (n & 3) | 8).toString(16);
            }),
      };
    const f = new FormData();
    f.append("request", pending.id);
    f.append("data", str);
    if (file) f.append("file", file);
    busy = true;
    try {
      await request(api(k, id), {
        method: "POST",
        body: f,
        headers: { "X-Uganda": d.token },
      });
      pending = null;
      dirty = false;
      if (k === "items") {
        data = await request(api("items", 0));
        codeList();
        return true;
      }
      if (drafts?.length) {
        await restoreDrafts(drafts, p.rows.length);
        return true;
      }
      location.reload();
      return true;
    } catch (e) {
      alert(e.message + "\n응답이 불확실하면 같은 내용으로 다시 시도하세요.");
    } finally {
      busy = false;
    }
  }
  if (sw)
    sw.onclick = async () => {
      if (busy) return;
      try {
        const d = await request(api("switch", 0)),
          a = active(d);
        if (!a) return alert("시스템에서 첫 힐링미션을 등록해 주세요.");
        const dialog = document.createElement("dialog");
        dialog.style.cssText =
          "margin:auto;padding:24px;border-radius:16px;width:min(92%,460px);color:#172b48";
        dialog.innerHTML =
          '<h2 style="font-weight:bold">힐링미션 전환</h2><p>현재 ' +
          esc(label(a)) +
          '</p><select class="ui-select" style="width:100%;margin:20px 0">' +
          missions(d.missions, a.seq) +
          '</select><div style="display:flex;justify-content:end;gap:8px">' +
          btn("close", "취소") +
          btn("switch", "전환", "", "site-button-primary") +
          "</div>";
        document.body.append(dialog);
        dialog.onclose = () => {
          dialog.remove();
          sw.focus();
        };
        dialog.showModal();
        dialog.onclick = async (e) => {
          const action = e.target.dataset.action;
          if (action === "close") dialog.close();
          if (action !== "switch") return;
          const x = d.missions.find(
            (r) => r.seq == dialog.querySelector("select").value,
          );
          if (
            !canLeave() ||
            !confirm(
              "모든 사용자의 힐링미션 기본 차수를 " +
                label(x) +
                "로 전환할까요?",
            )
          )
            return;
          if (await save("mission", x.seq, d, { op: "switch", v: x.v }))
            dialog.close();
        };
      } catch (e) {
        alert(e.message);
      }
    };
  const gender = { M: "남자", F: "여자" },
    member = { 1: "목자", 2: "목동", 3: "양" },
    student = { G: "학사", S: "학생" },
    method = { 1: "계좌이체", 2: "현금납부" };
  const pairs = (x) => Object.entries(x);
  const pick = (key, value, list) =>
    '<select class="ui-select" name="' +
    key +
    '">' +
    options([["", "선택"], ...list], value ?? "") +
    "</select>";
  const input = (key, value = "", max = 100, type = "text") =>
    '<input class="ui-input" name="' +
    key +
    '" type="' +
    type +
    '" maxlength="' +
    max +
    '" value="' +
    esc(value) +
    '" ' +
    (type === "number" ? 'min="1" step="1"' : "") +
    ">";
  function field(title, control, help = "") {
    const mandatory = title.endsWith(" *");
    const id = "ug-" + control.match(/name="([^"]+)"/)[1];
    return (
      '<div class="grid"><div><label for="' +
      id +
      '">' +
      title.replace(" *", "") +
      "</label>" +
      (mandatory ? '<span class="site-required-mark">필수</span>' : "") +
      "</div><div>" +
      control.replace('name="', 'id="' + id + '" name="') +
      (help ? '<p class="site-form-help">' + help + "</p>" : "") +
      "</div></div>"
    );
  }
  const formatAmount = (v) => BigInt(v).toLocaleString("ko-KR");
  const amount = (key, v) =>
    input(key, v == null || v === "" ? "" : formatAmount(v), 23).replace(
      "<input",
      '<input inputmode="numeric" data-amount',
    );
  const amountDigits = (v) => {
    if (
      !/^(?:\d+|\d{1,3}(,\d{3})+)$/.test(v) ||
      v.replaceAll(",", "").length > 18
    )
      throw Error("원 단위 숫자를 입력하세요.");
    return v.replaceAll(",", "");
  };
  const money = (v) => String(BigInt(amountDigits(v)));
  const val = (el, key) =>
    el.querySelector('[name="' + key + '"]').value.trim();
  const required = (el, key) => {
    const v = val(el, key);
    if (!v) throw Error("필수 항목을 입력해 주세요.");
    return v;
  };
  let people, live, fees, form, editing, working;
  function draw() {
    people = data.people;
    live = people.filter((x) => x.reg_state === "A");
    fees = BigInt(data.totals.fees);
    body.innerHTML =
      (kind !== "mission" && m
        ? '<div class="site-admin-filterbar"><select aria-label="힐링미션 차수" class="ui-select site-readonly-input" id="ugSelect" disabled>' +
          missions([selected], m) +
          "</select></div>"
        : "") + '<div id="ugWork"></div>';
    working = body.querySelector("#ugWork");
    if (kind !== "mission" && !m) {
      working.innerHTML =
        '<a href="/uganda/mission">첫 힐링미션을 등록하세요 →</a>';
      return;
    }
    if (kind === "registration") registration();
    else if (kind === "status") status();
    else list();
  }
  function summary(pairs) {
    return (
      '<div class="site-regist-summary"><div class="site-regist-summary-content">' +
      pairs
        .map(
          ([name, v]) =>
            '<div class="site-regist-summary-main"><span class="site-regist-summary-label">' +
            name +
            '</span><b class="site-regist-summary-amount">' +
            v +
            "</b></div>",
        )
        .join("") +
      "</div></div>"
    );
  }
  const codeTypes = [
    [1, "수입코드"],
    [2, "지출코드"],
  ];
  let codeType = 0;
  function codeList() {
    const items = data.items.filter(
      (x) => !codeType || x.cash_type === codeType,
    );
    body.innerHTML =
      '<div class="site-admin-filterbar"><select class="ui-select" id="ugType" aria-label="코드구분">' +
      options([[0, "전체 (코드구분)"], ...codeTypes], codeType) +
      '</select></div><div class="ug-list-heading"><span>목록 (코드값 순)</span><span>총 ' +
      items.length +
      "개</span></div>" +
      table(
        [
          "연번",
          "코드구분",
          "코드명",
          "코드값",
          "비고",
          "거래 건수",
          "사용여부",
          "관리",
        ],
        items.map((x, i) => [
          i + 1,
          x.cash_type === 1 ? "수입" : "지출",
          esc(x.item_nm),
          x.seq,
          esc(x.item_desc),
          x.is_registration_fee ? "—" : x.usage_count,
          x.enabled ? "사용" : "미사용",
          x.is_registration_fee ? "고정" : btn("edit", "수정", x.seq),
        ]),
      ) +
      '<div class="site-admin-actions">' +
      btn("new", "신규", "", "site-button-primary") +
      '</div><p class="site-admin-help">모든 힐링미션 차수에서 공통으로 사용합니다. 등록비는 등록관리에서 자동 집계됩니다. 미사용 코드는 기존 거래에만 남습니다.</p>';
    body.querySelector("#ugType").onchange = (e) => {
      codeType = Number(e.target.value);
      history.replaceState(
        null,
        "",
        location.pathname + (codeType ? "?type=" + codeType : ""),
      );
      codeList();
    };
  }
  function codeEdit(x) {
    if (x.is_registration_fee) return;
    editing = x;
    body.innerHTML =
      '<div class="site-entry-form-section" id="ugForm">' +
      '<div class="site-entry-form-title">' +
      (x.seq ? "수정" : "신규") +
      '<span class="site-entry-form-subtitle">힐링미션 수입·지출 코드</span></div>' +
      '<div class="site-entry-form-card border">' +
      field(
        "코드구분 *",
        pick("cash_type", x.cash_type || codeType, codeTypes),
      ) +
      (x.seq ? field("코드값", input("seq", x.seq)) : "") +
      field(
        "코드명 *",
        input("item_nm", x.item_nm, 50),
        x.usage_count ? "거래에 사용된 코드명은 변경할 수 없습니다." : "",
      ) +
      field("비고", input("item_desc", x.item_desc ?? "", 200)) +
      field(
        "사용여부 *",
        '<select class="ui-select" name="enabled">' +
          options(
            [
              [1, "사용"],
              [0, "미사용"],
            ],
            x.enabled === false ? 0 : 1,
          ) +
          "</select>",
      ) +
      '</div><div class="site-admin-actions">' +
      btn("close", "목록", "", "site-button-list") +
      btn("submit", "저장", "", "site-button-primary") +
      "</div></div>";
    form = body.querySelector("#ugForm");
    if (x.seq) {
      form.querySelector("[name=seq]").disabled = true;
      form.querySelector("[name=cash_type]").disabled = true;
      form.querySelector("[name=item_nm]").disabled = !!x.usage_count;
    }
    form.querySelector("input:enabled,select:enabled").focus();
  }
  function codeAction(action, id) {
    if (action === "close" && canLeave()) {
      dirty = false;
      codeList();
    }
    if (action === "new") codeEdit({});
    if (action === "edit")
      codeEdit(data.items.find((x) => x.seq === Number(id)));
    if (action !== "submit") return;
    const cash_type = Number(required(form, "cash_type"));
    const enabled = Number(required(form, "enabled"));
    const item_nm = required(form, "item_nm");
    if (
      data.items.some(
        (x) =>
          x.seq !== editing.seq &&
          x.cash_type === cash_type &&
          x.item_nm.replaceAll(" ", "") === item_nm.replaceAll(" ", ""),
      )
    )
      throw Error("같은 구분에 이미 등록된 코드명입니다.");
    if (codeType && codeType !== cash_type) {
      codeType = cash_type;
      history.replaceState(null, "", location.pathname + "?type=" + codeType);
    }
    save("items", 0, data, {
      op: "save",
      seq: editing.seq,
      v: editing.v,
      cash_type,
      item_nm,
      item_desc: val(form, "item_desc"),
      enabled,
    });
  }
  function feeLabel() {
    const { fee_item_seq, fee_item_nm } = data.totals;
    return (
      '<span data-cash-item-seq="' +
      esc(fee_item_seq) +
      '" title="코드값 ' +
      esc(fee_item_seq) +
      '">' +
      esc(fee_item_nm) +
      "</span>"
    );
  }
  function list() {
    const mission = kind === "mission",
      income = kind === "income",
      name = income ? "수입" : "지출";
    const rows = mission ? data.missions : data.payments;
    const heading =
      '<div class="ug-list-heading"><span>목록</span>' +
      (mission
        ? ""
        : "<strong>" +
          name +
          " 합계 " +
          won(income ? data.totals.income : data.totals.spent) +
          "</strong>") +
      "</div>";
    const actions =
      '<div class="site-admin-actions">' +
      btn("new", "신규", "", "site-button-primary") +
      (mission
        ? ""
        : '<a class="site-button site-button-secondary inline-flex" href="/uganda/items?type=' +
          (income ? 1 : 2) +
          '">코드관리</a>') +
      "</div>";
    const lines = rows.map((x, i) =>
      mission
        ? [
            i + 1,
            esc(missionName(x)),
            esc(x.place),
            x.start_date + " ~ " + x.end_date,
            x.is_active ? "사용" : "미사용",
            fileLink(x),
            btn("edit", "수정", x.seq),
          ]
        : [
            i + (income ? 2 : 1),
            esc(x.item_nm),
            esc(x.payment_item),
            won(x.payment),
            x.payment_dt,
            fileLink(x),
            esc(x.payment_item_desc),
            btn("edit", "수정", x.seq),
          ],
    );
    if (income)
      lines.unshift([
        1,
        feeLabel(),
        '<a href="/uganda/registration">등록비 전체</a>',
        won(fees),
        "—",
        "—",
        "자동 집계",
        "",
      ]);
    working.innerHTML =
      heading +
      table(
        mission
          ? ["연번", "차수 · 미션명", "장소", "기간", "사용", "첨부", "관리"]
          : [
              "연번",
              name + "항목",
              name + "내용",
              "금액",
              "일자",
              "증빙",
              "비고",
              "관리",
            ],
        lines,
      ) +
      actions;
  }
  function edit(x) {
    editing = x;
    working.innerHTML =
      '<div id="ugForm" class="site-entry-form-section"></div>';
    form = working.firstElementChild;
    const mission = kind === "mission";
    const today = new Date(Date.now() + 32400000).toISOString().slice(0, 10);
    const html = mission
      ? field("차수 *", input("mission_no", x.mission_no, 9, "number")) +
        field(
          "미션명 *",
          input("mission_name", x.mission_name ?? "우간다 힐링미션"),
        ) +
        field("장소 *", input("place", x.place, 200)) +
        field(
          "기간 *",
          '<div class="site-date-range">' +
            input("start_date", x.start_date, 10, "date")
              .replace("ui-input", "ui-input site-date-input")
              .replace("<input", '<input aria-label="시작일"') +
            '<span class="site-date-separator">~</span>' +
            input("end_date", x.end_date, 10, "date")
              .replace("ui-input", "ui-input site-date-input")
              .replace("<input", '<input aria-label="종료일"') +
            "</div>",
        ) +
        field(
          "소개",
          '<textarea class="ui-input" name="introduction">' +
            esc(x.introduction) +
            "</textarea>",
        ) +
        field("납부계좌", input("bank_info", x.bank_info, 300)) +
        field(
          "사용여부",
          '<select class="ui-select site-readonly-input" name="use" disabled>' +
            options(
              [
                [1, "사용"],
                [0, "미사용"],
              ],
              x.is_active || !data.missions.length ? 1 : 0,
            ) +
            "</select>",
          "사용 차수는 상단 힐링미션 전환에서 변경하세요.",
        )
      : field(
          "항목 *",
          pick(
            "cash_item_seq",
            x.cash_item_seq,
            data.items
              .filter((r) => r.enabled || x.cash_item_seq === r.seq)
              .map((r) => [r.seq, r.item_nm]),
          ),
        ) +
        field("내용 *", input("payment_item", x.payment_item, 200)) +
        field("금액 *", amount("payment", x.payment)) +
        field(
          "일자 *",
          input("payment_dt", x.payment_dt || today, 10, "date"),
        ) +
        field(
          "비고",
          input("payment_item_desc", x.payment_item_desc, 1000),
          kind === "income" ? "외화는 환산 근거를 기록해 주세요." : "",
        );
    form.innerHTML =
      '<div class="site-entry-form-title">' +
      (x.seq ? "수정" : "신규") +
      '<span class="site-entry-form-subtitle">' +
      (mission
        ? "힐링미션 기본 정보"
        : kind === "income"
          ? "수입 정보"
          : "지출 정보") +
      '</span></div><div class="site-entry-form-card border">' +
      html +
      field(
        "첨부파일",
        '<input name="attachment" type="file" accept=".jpg,.jpeg,.png,.pdf">' +
          (x.filename
            ? '<div class="ug-file">' +
              fileLink(x) +
              ' <label><input type="checkbox" name="remove"> 기존 첨부 삭제</label></div>'
            : ""),
        "PDF, JPG, PNG 파일만 첨부할 수 있습니다. (최대 10MB)",
      ) +
      '</div><div class="site-admin-actions">' +
      btn("close", "목록", "", "site-button-list") +
      btn("submit", "저장", "", "site-button-primary") +
      (x.seq ? btn("delete", "삭제") : "") +
      "</div>";
    form.querySelector("input,select").focus();
    form.scrollIntoView({ block: "nearest" });
  }
  function submit(del) {
    const x = editing,
      mission = kind === "mission",
      p = { op: del ? "delete" : "save", v: x.v, seq: x.seq };
    let f;
    if (!del) {
      for (const key of mission
        ? ["mission_no", "mission_name", "place", "start_date", "end_date"]
        : ["cash_item_seq", "payment_item", "payment", "payment_dt"])
        p[key] = required(form, key);
      if (mission) {
        if (!/^[1-9]\d*$/.test(p.mission_no) || p.start_date > p.end_date)
          throw Error("차수와 기간을 확인하세요.");
        p.bank_info = val(form, "bank_info");
        p.introduction = val(form, "introduction");
      } else {
        p.payment = money(p.payment);
        if (p.payment === "0") throw Error("양수만 가능합니다.");
        p.payment_item_desc = val(form, "payment_item_desc");
        if (
          /등록비|환불/.test(p.payment_item) &&
          !confirm(
            "등록비와 환불은 등록관리에서 처리합니다. 별도 거래가 맞나요?",
          )
        )
          return;
      }
      f = form.querySelector("[type=file]").files[0];
      p.remove = Number(!!form.querySelector("[name=remove]:checked"));
      if (f && (p.remove || f.size > 10485760 || !f.size))
        throw Error("첨부파일과 삭제 선택을 확인하세요.");
    }
    if (!mission && !del && BigInt(p.payment) < BigInt(x.payment || 0)) {
      p.reason = prompt("변경 사유")?.trim();
      if (!p.reason) return;
    }
    const target = mission
      ? p.mission_name || x.mission_name
      : label(selected) +
        " · " +
        (kind === "income" ? "수입" : "지출") +
        " · " +
        (p.payment_item || x.payment_item) +
        " " +
        won(p.payment || x.payment);
    const question = del ? "정말로 삭제하시겠습니까?" : "저장할까요?";
    if (!confirm(target + "\n" + question)) return;
    save(kind, mission ? x.seq || 0 : m, data, p, f);
  }
  const removed = new Map();
  const registrationFields = {
    nm: "이름",
    g: "성별",
    mt: "회원구분",
    st: "학생여부",
    p: "납부금액",
    pm: "납부방법",
  };
  function row(x = {}) {
    return (
      '<tr data-id="' +
      (x.seq || 0) +
      '">' +
      [
        '<span class="ug-row-number"></span>',
        input("nm", x.person_name, 50),
        pick("g", x.gender, pairs(gender)),
        pick("mt", x.member_type, pairs(member)),
        pick("st", x.student_type, pairs(student)),
        amount("p", x.paid_amount).replace(
          "<input",
          '<input aria-label="납부금액" aria-required="true" placeholder="1원 이상"',
        ),
        pick("pm", x.pay_method, pairs(method)),
        input("memo", x.memo, 500),
        btn("drop", "행삭제", "", "site-button-danger"),
      ]
        .map((z) => "<td>" + z + "</td>")
        .join("") +
      "</tr>"
    );
  }
  function registration() {
    removed.clear();
    const c = people.filter((x) => x.reg_state === "C");
    working.innerHTML =
      registrationSummary(live.length, fees) +
      '<div class="site-admin-actions">' +
      (c.length
        ? btn(
            "cancelled",
            cancelled ? "명단으로" : "취소 내역 (" + c.length + ")",
          )
        : "") +
      (cancelled
        ? ""
        : btn("append", "행 추가") +
          btn("batch", "저장", "", "site-button-primary")) +
      "</div>";
    if (cancelled) {
      working.innerHTML += table(
        ["이름", "취소일", "잔액", "납부방법", "처리"],
        c.map((x) => [
          esc(x.person_name),
          x.cancelled_at,
          won(x.paid_amount),
          method[x.pay_method] || "—",
          (BigInt(x.paid_amount) > 0
            ? btn("restore", "복원", x.seq) + btn("refund", "환불", x.seq)
            : "") + btn("correct", "정정", x.seq),
        ]),
      );
      return;
    }
    working.innerHTML +=
      '<p class="site-admin-help">비고 외 모든 항목은 필수이며 납부금액은 1원 이상입니다. 빈 행과 비고만 입력한 행은 건너뜁니다. 행삭제는 저장을 확정해야 반영됩니다.</p><div id="ugBatchNotice" role="status"></div>' +
      table(
        [
          "연번",
          "이름",
          "성별",
          "회원구분",
          "학생여부",
          "납부금액",
          "납부방법",
          "비고",
          "관리",
        ],
        [],
      );
    const tbody = working.querySelector("tbody");
    tbody.innerHTML = live.length ? live.map(row).join("") : row();
  }
  function registrationSummary(count, total) {
    return (
      '<div class="site-regist-summary"><div class="site-regist-summary-content">' +
      '<div class="site-regist-summary-main"><span class="site-regist-summary-label">총 등록비</span>' +
      '<strong class="site-regist-summary-amount">' +
      won(total) +
      "</strong>" +
      '<span class="site-regist-summary-count">' +
      count +
      "명</span></div></div></div>"
    );
  }
  function positiveAmount(value) {
    const p = money(value);
    if (p === "0") throw Error("납부금액은 1원 이상이어야 합니다.");
    return p;
  }
  function preview() {
    let total = BigInt(data.totals.retained ?? 0),
      count = 0;
    for (const r of working.querySelectorAll("tbody tr")) {
      const result = registrationValues(r);
      if (result && !result.errors.length) {
        total += BigInt(result.values.p);
        count++;
      } else if (+r.dataset.id) {
        total += BigInt(live.find((x) => x.seq == r.dataset.id).paid_amount);
        count++;
      }
    }
    working.querySelector("#ugBatchNotice").textContent = removed.size
      ? "저장 시 " + removed.size + "명 삭제 예정"
      : "";
    working.querySelector(".site-regist-summary-label").textContent =
      "총 등록비 (저장 전)";
    working.querySelector(".site-regist-summary-count").textContent =
      count + "명";
    working.querySelector(".site-regist-summary-amount").textContent =
      won(total);
  }
  function registrationValues(r, mark = false) {
    // Memo alone does not start a registration. Only the delete button queues a deletion.
    if (!Object.keys(registrationFields).some((key) => val(r, key))) {
      r.querySelectorAll("[aria-invalid]").forEach((el) =>
        el.removeAttribute("aria-invalid"),
      );
      return null;
    }
    const values = { memo: val(r, "memo") },
      errors = [];
    for (const [key, title] of Object.entries(registrationFields)) {
      const input = r.querySelector('[name="' + key + '"]');
      let value = input.value.trim(),
        error = "";
      if (!value) error = title;
      else if (key === "p") {
        try {
          value = positiveAmount(value);
        } catch {
          error = "납부금액(1원 이상 정수)";
        }
      }
      if (error) errors.push(error);
      if (mark) {
        if (error) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      }
      values[key] = ["mt", "pm"].includes(key) ? Number(value) : value;
    }
    return { values, errors };
  }

  // Keep unsaved input and its original version when only part of a batch was saved.
  async function restoreDrafts(drafts, savedCount) {
    dirty = true;
    try {
      const updated = await request(api(kind, m));
      for (const { original } of drafts) {
        if (!original) continue;
        const current = updated.people.find((x) => x.seq === original.seq);
        if (!current || current.v !== original.v)
          throw Error("다른 사용자가 미완성 행을 변경했습니다.");
      }
      data = updated;
      draw();
      const tbody = working.querySelector("tbody");
      if (!live.length) tbody.replaceChildren();
      for (const { r, original, index } of drafts) {
        if (original)
          tbody
            .querySelector('tr[data-id="' + original.seq + '"]')
            .replaceWith(r);
        else tbody.insertBefore(r, tbody.rows[index] || null);
      }
      preview();
      working.querySelector("#ugBatchNotice").textContent =
        savedCount +
        "건 저장 완료 · " +
        drafts.length +
        "개 행은 입력을 마친 뒤 다시 저장하세요.";
      tbody.querySelector('[aria-invalid="true"]')?.focus();
    } catch (e) {
      working.querySelector('[data-action="batch"]').disabled = true;
      alert(
        "완성된 행은 저장됐습니다. 미완성 행의 입력 내용을 복사한 뒤 새로 조회하세요.\n" +
          e.message,
      );
    }
  }
  async function batch() {
    const changes = [],
      drafts = [],
      warnings = [],
      names = new Set();
    const originals = new Map(live.map((x) => [x.seq, x]));
    let dup = false,
      n = 0;
    for (const r of working.querySelectorAll("tbody tr")) {
      n++;
      const x = originals.get(+r.dataset.id);
      const result = registrationValues(r, true);
      if (!result) continue;
      const { values, errors } = result;
      if (errors.length) {
        drafts.push({ r, original: x, index: n - 1 });
        warnings.push(n + "행 · " + errors.join(", "));
        continue;
      }
      try {
        const { nm, g, mt, st, p, pm, memo } = values;
        if (names.has(nm)) dup = true;
        names.add(nm);
        const z = {
          n,
          o: x ? "U" : "I",
          i: x?.seq,
          v: x?.v,
          nm,
          g,
          mt,
          st,
          p,
          pm,
          memo,
        };
        if (x) {
          const detailsChanged =
            nm !== x.person_name ||
            g !== x.gender ||
            mt !== x.member_type ||
            st !== x.student_type ||
            memo !== (x.memo || "");
          if (!detailsChanged && p === x.paid_amount && pm === x.pay_method)
            continue;
          if (
            BigInt(p) < BigInt(x.paid_amount) ||
            (x.pay_method && x.pay_method !== pm)
          ) {
            let refund = false;
            if (BigInt(p) < BigInt(x.paid_amount)) {
              const choice = prompt(
                nm +
                  " · 금액 감소 사유를 선택하세요. 1 실제 반환 완료 / 2 입력 오류 정정",
              );
              if (!["1", "2"].includes(choice)) return;
              refund = choice === "1";
            }
            if (refund && pm && pm !== x.pay_method)
              throw Error("환불 시 원래 방법을 유지하세요.");
            z.o = refund ? "F" : "E";
            if (refund) z.p = String(BigInt(x.paid_amount) - BigInt(p));
            z.why = prompt(
              (refund ? "환불" : "정정") +
                " 사유 · " +
                won(x.paid_amount) +
                " → " +
                won(p),
            )?.trim();
            if (!z.why) return;
          }
        }
        changes.push(z);
      } catch (e) {
        r.scrollIntoView({ block: "center" });
        throw Error(n + "행 " + e.message);
      }
    }
    for (const x of removed.values())
      changes.push({
        n: ++n,
        o: "D",
        i: x.seq,
        v: x.v,
        why: "등록관리 행삭제",
      });
    if (warnings.length) {
      alert(
        "다음 행은 저장에서 제외됩니다. 필수 항목을 확인하세요.\n" +
          warnings.join("\n"),
      );
      working.querySelector('[aria-invalid="true"]')?.focus();
    }
    if (!changes.length) {
      if (!warnings.length)
        working.querySelector("#ugBatchNotice").textContent =
          "변경된 행이 없습니다.";
      return;
    }
    if (dup && !confirm("같은 이름이 있습니다. 동명이인인가요?")) return;
    const deletion = removed.size
      ? "\n" +
        removed.size +
        "명의 등록 자료가 영구 삭제되며 총 등록비에서 " +
        won(
          [...removed.values()].reduce(
            (sum, x) => sum + BigInt(x.paid_amount),
            0n,
          ),
        ) +
        "을 뺍니다."
      : "";
    if (
      !confirm(
        label(selected) +
          " · " +
          changes.length +
          "건을 저장할까요?" +
          deletion,
      )
    )
      return;
    const panel = working;
    panel.inert = true;
    try {
      await save(kind, m, data, { op: "batch", rows: changes }, null, drafts);
    } finally {
      panel.inert = false;
    }
  }
  function status() {
    const t = data.totals,
      n = t.registered_count;
    working.innerHTML =
      '<div class="site-tabs" role="group" aria-label="현황 선택">' +
      '<button type="button" class="site-tab-link" data-action="people" aria-pressed="' +
      !tab +
      '">등록현황</button>' +
      '<button type="button" class="site-tab-link" data-action="money" aria-pressed="' +
      tab +
      '">수입지출현황</button></div>';
    if (!tab) {
      working.innerHTML += registrationSummary(n, fees);
      for (const [title, labels, counts] of [
        ["학생여부", student, [t.graduate, n - t.graduate]],
        ["성별", gender, [t.male, n - t.male]],
        ["회원구분", member, [t.shepherd, t.leader, n - t.shepherd - t.leader]],
      ])
        working.innerHTML += table(
          [title, "인원"],
          Object.values(labels).map((v, i) => [v, counts[i] + "명"]),
        );
      working.innerHTML += table(
        ["납부방법", "금액"],
        [
          ["계좌이체", won(t.transfer)],
          ["현금납부", won(fees - BigInt(t.transfer))],
        ],
      );
    } else {
      working.innerHTML += summary([
        ["총수입", won(t.income)],
        ["총지출", won(t.spent)],
        ["잔액", won(t.balance)],
      ]);
      for (const type of [1, 2]) {
        const rows = data.groups
          .filter((g) => g.cash_type === type)
          .map((g) => [esc(g.item_nm), won(g.total)]);
        if (type === 1) rows.unshift([feeLabel(), won(fees)]);
        rows.push(["합계", won(type === 1 ? t.income : t.spent)]);
        working.innerHTML += table(
          [type === 1 ? "수입항목" : "지출항목", "금액"],
          rows,
        );
      }
    }
  }
  // Edit raw digits and format only when focus leaves the field.
  body.addEventListener("focusin", ({ target }) => {
    if (!target.matches("input[data-amount]")) return;
    target.value = target.value.replaceAll(",", "");
    target.dataset.digits = target.value;
    target.select();
  });
  body.addEventListener("beforeinput", (e) => {
    const field = e.target;
    if (!field.matches("input[data-amount]") || !e.data || e.isComposing)
      return;
    const length =
      field.value.length - (field.selectionEnd - field.selectionStart);
    if (/\D/.test(e.data) || length + e.data.length > 18) e.preventDefault();
  });
  body.addEventListener("paste", (e) => {
    const field = e.target;
    if (!field.matches("input[data-amount]")) return;
    e.preventDefault();
    const text = e.clipboardData.getData("text").trim();
    // Reject invalid amounts as a whole so that -100 or 1.5 cannot become 100 or 15.
    let digits;
    try {
      digits = amountDigits(text);
    } catch {
      return;
    }
    const { selectionStart, selectionEnd } = field;
    if (
      field.value.length - (selectionEnd - selectionStart) + digits.length >
      18
    )
      return;
    field.setRangeText(digits, selectionStart, selectionEnd, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  body.oninput = (e) => {
    const field = e.target;
    if (field.matches("input[data-amount]")) {
      if (!/^\d{0,18}$/.test(field.value)) {
        field.value = field.dataset.digits || "";
        return;
      }
      field.dataset.digits = field.value;
    }
    if (e.target.id === "ugSelect" || e.target.id === "ugType") return;
    dirty = true;
    if (kind === "registration" && !cancelled) {
      e.target.removeAttribute("aria-invalid");
      preview();
    }
  };
  body.addEventListener("focusout", ({ target }) => {
    if (target.matches("input[data-amount]") && target.value)
      target.value = formatAmount(target.value);
  });
  body.onkeydown = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
  };
  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b || busy) return;
    const { action: a, id } = b.dataset;
    try {
      if (kind === "items") return codeAction(a, id);
      if (["money", "people"].includes(a)) {
        tab = a === "money";
        history.replaceState(
          null,
          "",
          location.pathname + (tab ? "#money" : ""),
        );
        status();
      }
      if (["new", "edit", "close", "cancelled"].includes(a) && !canLeave())
        return;
      if (a === "new" || a === "edit") {
        dirty = false;
        edit(
          id
            ? (kind === "mission" ? data.missions : data.payments).find(
                (x) => x.seq == id,
              )
            : {},
        );
      }
      if (a === "close") {
        dirty = false;
        list();
      }
      if (a === "submit" || a === "delete") submit(a === "delete");
      if (a === "append") {
        const tbody = working.querySelector("tbody");
        tbody.insertAdjacentHTML("beforeend", row());
        tbody.lastElementChild.querySelector("input").focus();
      }
      if (a === "batch") await batch();
      if (a === "cancelled") {
        dirty = false;
        cancelled = !cancelled;
        registration();
      }
      if (a === "drop") {
        const r = b.closest("tr"),
          x = live.find((x) => x.seq == r.dataset.id);
        if (x) removed.set(x.seq, x);
        r.remove();
        dirty = true;
        preview();
      }
      if (["restore", "refund", "correct"].includes(a)) {
        const x = people.find((x) => x.seq == id),
          o = { restore: "R", refund: "F", correct: "E" }[a];
        const z = { n: 1, i: x.seq, v: x.v, o };
        if (o !== "R") {
          const value = prompt(o === "F" ? "실제 환불액" : "정정 후 잔액");
          if (value === null) return;
          z.p = o === "F" ? positiveAmount(value) : money(value);
          if (o === "E" && z.p !== "0") {
            z.pm = +prompt("1 계좌이체 / 2 현금납부", x.pay_method || 1);
            if (![1, 2].includes(z.pm)) return;
          }
        }
        z.why = prompt(x.person_name + " " + b.textContent + " 사유")?.trim();
        if (z.why && confirm("처리할까요?"))
          save(kind, m, data, { op: "batch", rows: [z] });
      }
    } catch (err) {
      alert(err.message);
    }
  };
  (async () => {
    if (kind === "items") {
      const filter = Number(new URLSearchParams(location.search).get("type"));
      codeType = [1, 2].includes(filter) ? filter : 0;
      data = await request(api("items", 0));
      codeList();
      return;
    }
    // Old bookmarks must not override the mission selected through the switch dialog.
    if (location.search)
      history.replaceState(null, "", location.pathname + location.hash);
    data = await request(api(kind, 0));
    selected = active(data);
    m = selected?.seq || 0;
    draw();
  })().catch((e) => {
    body.textContent = e.message + " ";
    const link = document.createElement("a");
    link.href = location.pathname;
    link.textContent =
      kind === "items" ? "코드 다시 조회" : "기본 차수 다시 조회";
    body.append(link);
  });
})();
