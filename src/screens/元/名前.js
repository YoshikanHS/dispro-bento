// アプリの名前（カード128・11/18 夜 先生「アプリの名前は生徒が決める。それまでは仮の名前」）
// 生徒が名前を決めたら、ここ（APP_NAME）だけ直す
// 前提：カードには「スイッチ.js か app.js の上」とあるが、トップ（../index.html）は app.js を読まないので、この小さなファイルにした
// ・data-app-name の付いた所に 名前を入れる
// ・body に data-app-title がある画面は、ブラウザのタブを「名前」（値があれば「名前｜値」）にする
const APP_NAME = "お弁当注文（仮）";

(() => {
  const apply = () => {
    for (const el of document.querySelectorAll("[data-app-name]")) el.textContent = APP_NAME;
    const sub = document.body && document.body.dataset.appTitle;
    if (sub !== undefined) document.title = sub ? APP_NAME + "｜" + sub : APP_NAME;
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
})();
