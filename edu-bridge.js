import { questionEngine, statStore, BANK_TEMPLATE } from '../edu-bank/src/index.js';

window.eduNova = (() => {
  const SUBJECTS = [["", "全科混合"], ["pinyin", "拼音"], ["math", "数学"], ["english", "英语"], ["chinese", "语文"]];
  const NAMES = { pinyin: "拼音", math: "数学", english: "英语", chinese: "语文" };
  const GRADES = [[0, "随机"], [1, "一年级"], [2, "二年级"], [3, "三年级"], [4, "四年级"], [5, "五年级"], [6, "六年级"]];
  const VOLUMES = [["", "不限"], ["up", "上册"], ["down", "下册"]];
  const KEY = "nova.sunchase4.edu";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const cfg = Object.assign({ subject: "", grade: 4, volume: "" }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { } };
  const qMap = new WeakMap();
  let cache = null;
  const ready = Promise.all([questionEngine.ready, statStore.whenReady()]).then(() => { cache = null; });
  const label = () => `${cfg.subject ? NAMES[cfg.subject] : "全科题库"} · ${cfg.grade ? cfg.grade + "年级" : "全年级"}`;

  function toRow(q) {
    const cq = q.input ? questionEngine.toChoice(q) : q;
    const ds = (cq.options || []).filter((o) => o != null && String(o) !== String(cq.answer)).slice(0, 3).map(String);
    const row = [cq.text, String(cq.answer), ds[0] || "", ds[1] || "", ds[2] || "", cq.tip || cq.kp || ""];
    qMap.set(row, q);
    return row;
  }

  function buildBank(count = 72) {
    if (cache && cache.length === count) return cache;
    const subs = cfg.subject ? [cfg.subject] : ["pinyin", "math", "english", "chinese"];
    const out = [];
    for (let i = 0; i < count; i++) {
      const sub = subs[Math.floor(Math.random() * subs.length)];
      const grade = cfg.grade || 1 + Math.floor(Math.random() * 6);
      const q = questionEngine.gen(sub, grade, undefined, cfg.volume || undefined);
      out.push({ name: `${NAMES[sub]}·${grade}年级`, row: toRow(q) });
    }
    cache = out;
    return out;
  }

  function record(row, ok, seconds = 0) {
    const q = row && qMap.get(row);
    if (q) statStore.record(q, !!ok, Math.max(0, Math.round(seconds)), "solo");
  }

  const opts = (list, val) => list.map(([v, t]) => `<option value="${v}" ${String(val) === String(v) ? "selected" : ""}>${t}</option>`).join("");

  function panelHtml(active) {
    const counts = questionEngine.customCount();
    const custom = Object.values(counts).reduce((a, b) => a + b, 0);
    return `<div class="eduBox">
      <div class="eduHead"><b>我的题库 · edu-bank</b><small>与植物大战僵尸共享题库 / 统计 / 错题本${custom ? " · 自定义 " + custom + " 题" : ""}</small></div>
      <div class="eduFields">
        <label>学科<select id="eduSubject">${opts(SUBJECTS, cfg.subject)}</select></label>
        <label>年级<select id="eduGrade">${opts(GRADES, cfg.grade)}</select></label>
        <label>册别<select id="eduVolume">${opts(VOLUMES, cfg.volume)}</select></label>
      </div>
      <div class="eduBtns">
        <button id="eduUse" class="${active ? "on" : ""}">${active ? "✓ 使用中" : "使用我的题库"}</button>
        <button id="eduImport">导入 JSON 题库</button>
        <button id="eduReport">学习报告</button>
        <input id="eduFile" type="file" accept=".json,application/json" hidden>
      </div>
    </div>`;
  }

  function reportHtml() {
    const r = statStore.report() || {};
    const w = statStore.wrongQuestions(8) || [];
    const subj = Object.entries(r.bySubject || {}).map(([k, v]) => `${NAMES[k] || k} ${v.total}题 / ${v.acc}%`).join("　");
    return `<p>累计 ${r.total || 0} 题，正确率 ${r.acc || 0}%，今日 ${r.today?.total || 0} 题，连续 ${r.streakDays || 0} 天（${r.storage || "本地存储"}）。</p>`
      + `<p>${subj}</p>`
      + `<p>错题本最近 ${w.length} 题：</p>`
      + (w.length ? `<ul class="eduWrong">${w.map((q) => `<li>${String(q.text).slice(0, 80)}</li>`).join("")}</ul>` : "<p>暂无错题</p>");
  }

  function bind({ use, rerender, dialog }) {
    const $ = (id) => document.getElementById(id);
    const change = (id, key, cast) => {
      const el = $(id);
      if (el) el.onchange = () => { cfg[key] = cast ? cast(el.value) : el.value; save(); cache = null; };
    };
    change("eduSubject", "subject");
    change("eduGrade", "grade", Number);
    change("eduVolume", "volume");
    if ($("eduUse")) $("eduUse").onclick = use;
    if ($("eduReport")) $("eduReport").onclick = () => dialog(reportHtml());
    if ($("eduImport") && $("eduFile")) {
      $("eduImport").onclick = () => $("eduFile").click();
      $("eduFile").onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const raw = JSON.parse(await file.text());
          await questionEngine.ready;
          const subject = cfg.subject || "english";
          const rows = Array.isArray(raw) ? raw : raw[subject] || Object.values(raw)[0];
          const n = questionEngine.importBank(subject, rows);
          cache = null;
          dialog(`<p>已导入 ${n} 道题到「${NAMES[subject] || subject}」题库，与植物大战僵尸共享。</p>`);
        } catch (err) {
          dialog(`<p>导入失败：${String(err.message || err)}</p><p>格式参考：${JSON.stringify(BANK_TEMPLATE).slice(0, 400)}</p>`);
        }
        e.target.value = "";
      };
    }
  }

  return { ready, label, buildBank, record, panelHtml, reportHtml, bind, clear: () => { cache = null; }, cfg };
})();

