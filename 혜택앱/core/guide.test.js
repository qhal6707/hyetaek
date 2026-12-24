"use strict";
const T = require("./_t.js"), Gd = require("./guide.js"), D = require("./date.js"), Data = require("./guide_data.js"), P = require("./profile.js"), Core = require("./index.js");
const { test, eq, ok, throws } = T;
const TODAY = "2026-12-17";
const base = (o) => Object.assign(P.defaultProfile(), o || {});
const end = (sid, tid, dates, today) => {
  let p = base(); Object.keys(dates).forEach((k) => { p = Gd.setDate(p, sid, k, dates[k], TODAY); });
  return Gd.tasks(sid, p, today || TODAY).find((x) => x.id === tid);
};

test("날짜 규칙: 달 더하기·말일·다음 달 25일·첫날 넣어 세기", () => {
  eq(Gd.offset("2026-01-31", { months: 1 }), "2026-02-28");
  eq(Gd.offset("2028-01-31", { months: 1 }), "2028-02-29");
  eq(Gd.offset("2026-12-17", { months: 1, incl: true }), "2027-01-16");
  eq(Gd.offset("2026-01-31", { months: 1, incl: true }), "2026-02-28", "그 달에 없는 날이면 말일에서 더 빼지 않는다");
  eq(Gd.offset("2026-08-31", { months: 6, last: true }), "2027-02-28");
  eq(Gd.offset("2026-12-03", { nextMonthDay: 25 }), "2027-01-25");
  eq(Gd.offset("2026-03-10", { nextYear: "05-31" }), "2027-05-31");
  eq(Gd.offset("2027-03-31", { months: -2, days: -1 }), "2027-01-30");
  eq(Gd.offset("x", { days: 1 }), null);
});
test("이사: 전입신고 14일, 임대차 신고는 계약일부터 30일", () => {
  eq(end("move", "report", { base: "2026-12-20" }).end, "2027-01-03");
  eq(end("move", "rent", { contract: "2026-12-01" }).end, "2026-12-31");
  eq(end("move", "rent", { base: "2026-12-20" }).state, "need");
});
test("전·월세 만기: 6개월 전 ~ 2개월 전(하루 여유)", () => {
  const v = end("lease", "tell", { base: "2027-03-31" });
  eq([v.start, v.end, v.state], ["2026-09-30", "2027-01-30", "open"]);
  eq(end("lease", "tell", { base: "2028-03-31" }).state, "later");
  eq(end("lease", "tell", { base: "2027-01-10" }).state, "past");
});
test("출산: 출생신고·60일·배우자 휴가", () => {
  eq(end("baby", "report", { base: "2026-12-10" }).end, "2027-01-09");
  eq(end("baby", "happy", { base: "2026-12-10" }).end, "2027-02-07");
  const v = end("baby", "dad", { base: "2026-12-10" }); eq([v.start, v.end], ["2026-10-21", "2027-04-09"]);
});
test("퇴사: 14일·12개월·임의계속가입 2개월·다음 해 5월", () => {
  eq(end("quit", "pay", { base: "2026-12-31" }).end, "2027-01-14");
  eq(end("quit", "job", { base: "2026-12-31" }).end, "2027-12-31");
  eq(end("quit", "nhis", { bill: "2027-02-10" }).end, "2027-04-10");
  eq([end("quit", "tax", { base: "2026-12-31" }).start, end("quit", "tax", { base: "2026-12-31" }).end], ["2027-05-01", "2027-05-31"]);
});
test("기초연금: 만 65세 생일 달의 한 달 전 1일부터", () => {
  const v = end("parent", "pension", { base: "1962-03-15" });
  eq([v.start, v.end], ["2027-02-01", "2027-03-31"]);
  const old = end("parent", "pension", { base: "1950-03-15" });
  eq([old.state, old.end, old.dday], ["todo", null, null], "이미 65세가 넘었으면 기한이 지났다고 하지 않는다"); ok(/지금 바로 신청/.test(old.note));
  eq(Gd.items(Gd.setDate(base(), "parent", "base", "1950-03-15", TODAY), TODAY), []);
});
test("상속: 3개월·말일부터 6개월·말일부터 1년", () => {
  eq(end("loss", "giveup", { base: "2026-12-05" }).end, "2027-03-05");
  eq(end("loss", "tax", { base: "2026-12-05" }).end, "2027-06-30");
  eq(end("loss", "find", { base: "2026-12-05" }).end, "2027-12-31");
  eq(end("loss", "report", { base: "2026-12-05" }).end, "2027-01-04");
});
test("사업: 등록 20일, 폐업은 다음 달 25일", () => {
  eq(end("biz", "open", { base: "2026-12-10" }).end, "2026-12-30");
  eq(end("biz", "vat", { close: "2026-12-10" }).end, "2027-01-25");
});
test("setDate·setDone·clearPlan: 원본은 그대로, 비면 지움, 잘못된 값은 오류", () => {
  const p0 = base(), p1 = Gd.setDate(p0, "move", "base", "2026-12-20", TODAY), p2 = Gd.setDone(p1, "move", "report", true, TODAY);
  eq(p0.plans, {}); eq(p1.plans.move.done, []); eq(p2.plans.move, { dates: { base: "2026-12-20" }, done: ["report"], at: TODAY });
  eq(Gd.progress("move", p2, TODAY).done, 1);
  eq(Gd.setDate(Gd.setDone(p2, "move", "report", false, TODAY), "move", "base", "", TODAY).plans, {});
  eq(Gd.clearPlan(p2, "move").plans, {});
  throws(() => Gd.setDate(p0, "move", "nope", "2026-12-20", TODAY)); throws(() => Gd.setDate(p0, "move", "base", "12/20", TODAY)); throws(() => Gd.setDone(p0, "zzz", "a", true, TODAY));
});
test("plans 는 저장·백업을 거쳐도 남고, 이상한 값은 버린다", () => {
  const p = Gd.setDone(Gd.setDate(base(), "move", "base", "2026-12-20", TODAY), "move", "stamp", true, TODAY);
  eq(P.sanitize(p).plans, p.plans);
  eq(P.sanitize(Object.assign({}, p, { plans: { "__proto__x": 1, move: { dates: { base: "어제" }, done: ["<b>"], at: "x" } } })).plans, { move: { dates: {}, done: [], at: null } });
  eq(P.sanitize(Object.assign({}, p, { plans: "x" })).plans, {});
});
test("일정: 12월 17일에는 자동차세 하반기가 열려 있고, 끝냈다고 하면 다음 해로 넘어간다", () => {
  const s = Gd.schedule(base(), TODAY), car = s.find((x) => x.key === "car-2");
  eq([car.end, car.open, car.dday], ["2026-12-31", true, 14]);
  ok(s.every((x, i) => i === 0 || s[i - 1].end <= x.end)); ok(!s.some((x) => x.quiet));
  const p = Gd.setCalDone(base(), "car-2", true, TODAY);
  ok(!Gd.schedule(p, TODAY).some((x) => x.key === "car-2")); eq(Gd.calendarItem("car-2", p, TODAY).end, "2027-12-31");
  eq(Gd.calendarItem("car-2", Gd.setCalDone(p, "car-2", false, TODAY), TODAY).end, "2026-12-31");
});
test("일정: 넣은 조건과 안 맞으면 빼고, all 이면 모두", () => {
  const worker = base({ birth: "1990-05-05", status: ["worker"], incomeBand: "b100" }), keys = (p, o) => Gd.schedule(p, TODAY, o).map((x) => x.key);
  ok(keys(worker).indexOf("vat-2") < 0); ok(keys(base({ status: ["founder"] })).indexOf("vat-2") >= 0);
  ok(keys(worker).indexOf("energy-26") < 0); ok(keys(worker).indexOf("kosaf-27-1") < 0); ok(keys(base({ status: ["student"] })).indexOf("kosaf-27-1") >= 0);
  ok(keys(worker, { all: true, days: 365 }).indexOf("vat-2") >= 0);
});
test("건강검진: 2026년은 짝수 해 출생, 2027년은 홀수 해 출생", () => {
  const has = (birth, today) => Gd.schedule(base({ birth: birth }), today).some((x) => x.key === "checkup");
  ok(has("1990-05-05", TODAY)); ok(!has("1991-05-05", TODAY)); ok(has("1991-05-05", "2027-11-10")); ok(!has("2010-05-05", TODAY));
  ok(!has("1991-05-05", "2027-02-01"), "연초에는 아직 안 띄운다(마감 60일 전부터)");
});
test("올해만 있는 일정은 지나면 사라진다", () => {
  ok(Gd.schedule(base(), "2027-01-08", { all: true, days: 400 }).every((x) => x.key !== "kosaf-27-1" && x.key !== "culture-26"));
});
test("안내 항목: 달력·알림·오늘 요약에 그대로 들어간다", () => {
  let p = Gd.setDate(base({ saved: ["cal:car-2"] }), "move", "base", "2026-12-20", TODAY);
  const items = Gd.items(p, TODAY); eq(items.map((x) => x.id), ["cal:car-2", "do:move:report"]);
  const ev = Core.calendar.eventsFor(items, p); ok(ev.some((e) => e.date === "2026-12-31" && e.label === "납부 마감")); ok(ev.some((e) => e.date === "2027-01-03" && e.label === "기한"));
  const rem = Core.reminders.plan(items, p, TODAY); ok(rem.some((r) => r.id === "do:move:report#end#0" || /전입신고/.test(r.title))); ok(rem.every((r) => !/신청 마감/.test(r.body)));
  const dg = Core.home.digest(p, [], [], TODAY, items); ok(JSON.stringify(dg).indexOf("자동차세") >= 0); eq(dg.top, []);
  p = Gd.setDone(p, "move", "report", true, TODAY); eq(Gd.items(p, TODAY).map((x) => x.id), ["cal:car-2"]);
});
test("item: 모르는 id 는 null, 조작된 id 도 안전", () => {
  ["cal:nope", "do:move", "do:move:zzz", "x", "", null, "do:../a:b", "do:constructor:a"].forEach((id) => eq(Gd.item(id, base(), TODAY), null));
});
test("자료 점검: id 중복 없음, 근거·링크는 https 공식 주소, 문구 금지어 없음", () => {
  const okHost = /(^|\.)(gov\.kr|go\.kr|or\.kr|re\.kr|co\.kr)$/, urls = [];
  const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") Object.keys(x).forEach((k) => { if (k === "url") urls.push(x[k]); else walk(x[k]); }); };
  walk([Data.SITUATIONS, Data.YEARLY, Data.FIXED, Data.APPROX, Data.HIDDEN]);
  ok(urls.length > 60); urls.forEach((u) => { ok(/^https:\/\//.test(u), u); ok(okHost.test(new URL(u).hostname) || new URL(u).hostname === "www.mnuri.kr", u); });
  const uniq = (a) => eq(new Set(a).size, a.length);
  uniq(Data.SITUATIONS.map((s) => s.id)); Data.SITUATIONS.forEach((s) => { uniq(s.tasks.map((t) => t.id)); s.tasks.forEach((t) => {
    ok(t.src || (t.go && t.go.route), s.id + "/" + t.id + " 근거 없음"); ok(/^[a-z0-9-]+$/.test(t.id));
    if (t.rule) ok(s.dates.some((d) => d.key === t.rule.base), s.id + "/" + t.id);
    if (t.tel) ok(Gd.phone(t.tel), t.tel);
  }); });
  uniq(Data.YEARLY.concat(Data.FIXED).map((x) => x.id)); Data.YEARLY.concat(Data.FIXED).forEach((x) => { ok(x.src && x.who && x.end && x.d, x.id); if (x.tel) ok(Gd.phone(x.tel) || /^1[0-9]{3}-[0-9]{4}$/.test(x.tel)); });
  Data.YEARLY.forEach((x) => { ok(D.isISO("2027-" + x.from) && D.isISO("2027-" + x.to) && x.from < x.to, x.id); });
  const txt = JSON.stringify(Data); ok(!/자격 있음|당첨 확률|순위 확정|무조건 받|100% 받/.test(txt)); ok(!/[—–]/.test(txt));
});
test("법령 자동 대조: 최근에 대조했으면 오래됨 기준을 늦추고, 바뀐 조문만 짚는다", () => {
  const law = { checkedAt: "2027-06-28T05:20:00+09:00", changed: [{ law: "주민등록법", articles: ["제16조"], ef: "2027-06-01" }, { law: "국민건강보험법", articles: ["제110조"], ef: "2027-06-01" }] };
  eq([Gd.stale("2027-07-01", law).old, Gd.stale("2027-07-01", law).law], [false, "2027-06-28"]);
  eq([Gd.stale("2027-07-20", law).old, Gd.stale("2027-07-20", law).law], [true, null], "대조가 2주 넘게 멈추면 원래 기준");
  eq(Gd.stale("2028-02-01", { checkedAt: "2028-01-31T00:00:00+09:00" }).old, true, "기관 안내는 400일이 지나면 어쨌든 알린다");
  eq(Gd.stale("2027-01-01", null).law, null); eq(Gd.stale("2027-01-01", { checkedAt: null }).law, null);
  eq(Gd.srcChange("주민등록법 제16조·제40조", law), { law: "주민등록법", articles: ["제16조"], ef: "2027-06-01" });
  eq(Gd.srcChange("주민등록법 제40조", law), null); eq(Gd.srcChange("국민건강보험법 시행령 제25조", law), null, "이름이 비슷한 다른 법은 아니다");
  eq(Gd.srcChange("정부24 안내 · 국민건강보험법 제110조", law).law, "국민건강보험법"); eq(Gd.srcChange("복지로", law), null); eq(Gd.srcChange(null, null), null);
});
test("stale: 확인한 지 180일이 지나면 알린다", () => { eq(Gd.stale(TODAY).old, false); eq(Gd.stale("2027-07-01").old, true); });
T.run("guide.test.js");
