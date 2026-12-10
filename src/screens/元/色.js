// 選んだ色をおぼえる（カード86）
// 「🎨 色」の切りかえ（theme-orange・theme-blue・theme-contrast）を押すと、<html> の data-theme を変えて、ブラウザにおぼえる。
// 開き直しても同じ色。入口・パン・2分割でも同じ色にする（どの画面でも <head> で いちばん先に読む）
// 前提：色は 注文表とは別に、このブラウザだけにおぼえる（"bento-theme"）。
//       色がちらつかないように、data.js より先に（<head> で）読むので、このファイルの中で読み書きする
// 前提：おぼえていないときは、その画面の <html> に書いてある色（無ければ オレンジ）のまま

(() => {
  const THEME_KEY = "bento-theme";
  const THEMES = ["orange", "green", "red", "blue", "contrast"]; // 248番で 緑・赤系を足した（青は 11/22 に「使わない」→ ボタンは出さないが、前に保存した人のために のこす）

  function saved() {
    try {
      const t = localStorage.getItem(THEME_KEY);
      return THEMES.includes(t) ? t : "";
    } catch (e) {
      return "";
    }
  }

  // 開いてすぐ（画面が出る前に）おぼえていた色にする
  const first = saved();
  if (first) document.documentElement.setAttribute("data-theme", first);

  // 切りかえのボタンに、選んでいる色を aria-pressed で出す
  function mark(theme) {
    for (const t of THEMES) {
      const btn = document.getElementById("theme-" + t);
      if (btn) btn.setAttribute("aria-pressed", t === theme ? "true" : "false");
    }
  }

  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (e) {
      // おぼえられないブラウザでも、今の画面の色は変わる
    }
    mark(theme);
  }

  function wire() {
    mark(document.documentElement.getAttribute("data-theme") || "orange");
    for (const t of THEMES) {
      const btn = document.getElementById("theme-" + t);
      if (btn) btn.addEventListener("click", () => setTheme(t));
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();

  // ほかのタブで色を変えたら、この画面も同じ色にする
  window.addEventListener("storage", (e) => {
    if (e.key === THEME_KEY && THEMES.includes(e.newValue)) {
      document.documentElement.setAttribute("data-theme", e.newValue);
      mark(e.newValue);
    }
  });
})();
