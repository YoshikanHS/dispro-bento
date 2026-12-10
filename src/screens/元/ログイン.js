// ログインの見本の動き（本物のログインはしない）
// ・ログインの画面（ログイン.html・ログイン_案B.html）：架空の人を選ぶと、その名前をおぼえて入口へ
// ・どの画面でも：いちばん上に「〇〇でログイン中・ログアウト」のバー（login-bar）を出す
//   （ログインしていないときは「ログインしていません（見本）・ログイン」）
// 名前をおぼえる・わすれるのは data.js（OrderData.login・logout）。注文には data.js が「注文した人」を入れる

// カード253：ログインの画面（ログイン.html）は 本物の部品に 無いので、ここでは 上のバーだけ（別のページへ 行かない）

// いちばん上のバーを作る（見た目は 🎨デザイン にお願い：login-bar・login-bar-name・login-bar-action）
function showLoginBar() {
  let bar = document.getElementById("login-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "login-bar";
    bar.id = "login-bar";
    document.body.prepend(bar);
  }
  bar.innerHTML = "";
  const user = OrderData.getUser();
  const name = document.createElement("span");
  name.className = "login-bar-name";
  if (user) {
    name.textContent = "👤 " + user + " でログイン中（見本）";
    const out = document.createElement("button");
    out.type = "button";
    out.className = "login-bar-action";
    out.id = "logout";
    out.textContent = "ログアウト";
    out.addEventListener("click", () => {
      OrderData.logout();
      showLoginBar();
      markAccount("");
    });
    bar.append(name, out);
  } else {
    name.textContent = "ログインしていません（見本）";
    bar.append(name);
  }
}

// ログインの画面：選んでいる人のボタンに aria-pressed="true"（ボタンの data-name で見分ける）
const accountButtons = [...document.querySelectorAll('[id^="login-account-"]')];
function markAccount(account) {
  for (const b of accountButtons) b.setAttribute("aria-pressed", b.dataset.name === account ? "true" : "false");
}

for (const b of accountButtons) {
  b.addEventListener("click", () => {
    // クラス・出席番号・名前を分けておぼえる（カード93。ボタンの data-class・data-number・data-person。架空）
    const info = {
      account: b.dataset.name,
      class: b.dataset.class || "",
      number: b.dataset.number || "",
      name: b.dataset.person || b.dataset.name,
    };
    // 先生（data-role="staff"）は 注文が「月末に請求」になる（カード126）
    if (b.dataset.role) info.role = b.dataset.role;
    if (!OrderData.login(info)) return;
    markAccount(b.dataset.name);
    showLoginBar();
  });
}

// 「学校のアカウントでログイン（見本）」は、まだ使えないことを知らせるだけ
const schoolButton = document.getElementById("login-school");
if (schoolButton) {
  schoolButton.addEventListener("click", () => {
    let note = document.getElementById("login-school-message");
    if (!note) {
      note = document.createElement("p");
      note.id = "login-school-message";
      note.className = "login-school-message";
      note.setAttribute("role", "status");
      schoolButton.after(note);
    }
    note.textContent = "学校のアカウントでのログインは、まだ使えません（見本です）。下の「架空の人」から選んでね";
  });
}

const loginInfo = OrderData.getUserInfo ? OrderData.getUserInfo() : null;
markAccount(loginInfo ? loginInfo.account : "");
showLoginBar();
