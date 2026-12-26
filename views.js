function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main>
    <h1>${esc(title)}</h1>
    ${body}
  </main>
</body>
</html>`;
}

function message(title, text, href, linkText) {
  return layout(title, `<p>${esc(text)}</p><p><a href="${href}">${esc(linkText)}</a></p>`);
}

const loginForm = () => layout('Вход в систему', `
  <form method="POST" action="/login">
    <label>Имя пользователя <input name="login" autocomplete="username" required></label>
    <label>Пароль <input type="password" name="password" autocomplete="current-password" required></label>
    <button>Вход</button>
  </form>
  <p><a href="/reg">Регистрация</a></p>`);

const regForm = () => layout('Регистрация нового пользователя', `
  <p class="hint">Логин и пароль: только английские буквы и цифры, от 6 до 50 символов.</p>
  <form method="POST" action="/reg">
    <label>Имя пользователя <input name="login" autocomplete="username" required></label>
    <label>Пароль <input type="password" name="password" autocomplete="new-password" required></label>
    <label>Подтверждение <input type="password" name="password2" autocomplete="new-password" required></label>
    <button>Регистрация</button>
  </form>
  <p><a href="/">Вход</a></p>`);

const mainPage = (user) => layout(`Здравствуйте, ${user.login}`, `
  <p>На вашем счету: <strong>${esc(user.balance)}</strong> условных единиц.</p>
  <ul>
    <li><a href="/send">Перевод другому пользователю</a></li>
    <li><a href="/password">Смена пароля</a></li>
    ${user.is_admin ? '<li><a href="/admin">Управление пользователями</a></li>' : '<li><a href="/delete">Удалить аккаунт</a></li>'}
  </ul>
  <form method="POST" action="/exit"><button class="secondary">Выход</button></form>`);

const sendForm = () => layout('Перевод средств', `
  <form method="POST" action="/send">
    <label>Получатель <input name="receiver" required></label>
    <label>Сумма <input name="sum" inputmode="decimal" required></label>
    <button>Выполнить перевод</button>
  </form>
  <p><a href="/main">В главное меню</a></p>`);

const passwordForm = () => layout('Смена пароля', `
  <form method="POST" action="/password">
    <label>Старый пароль <input type="password" name="old" autocomplete="current-password" required></label>
    <label>Новый пароль <input type="password" name="password" autocomplete="new-password" required></label>
    <label>Новый пароль ещё раз <input type="password" name="password2" autocomplete="new-password" required></label>
    <button>Сменить пароль</button>
  </form>
  <p><a href="/main">В главное меню</a></p>`);

const deleteForm = () => layout('Удаление аккаунта', `
  <p>Аккаунт и баланс будут удалены без возможности восстановления.</p>
  <form method="POST" action="/delete">
    <label>Введите пароль <input type="password" name="password" autocomplete="current-password" required></label>
    <button class="danger">Удалить мой аккаунт</button>
  </form>
  <p><a href="/main">В главное меню</a></p>`);

const adminPage = (users) => layout('Список пользователей', `
  ${users.map((u) => `
  <div class="row">
    <strong>${esc(u.login)}${u.is_admin ? ' (админ)' : ''}</strong>
    <form method="POST" action="/admin/set">
      <input type="hidden" name="user" value="${esc(u.login)}">
      <input name="balance" value="${esc(u.balance)}" inputmode="decimal" aria-label="Баланс ${esc(u.login)}">
      <button>Сохранить</button>
    </form>
    ${u.is_admin ? '' : `
    <form method="POST" action="/admin/delete" onsubmit="return confirm('Удалить пользователя?')">
      <input type="hidden" name="user" value="${esc(u.login)}">
      <button class="danger">Удалить</button>
    </form>`}
  </div>`).join('')}
  <p><a href="/main">В главное меню</a></p>`);

module.exports = { message, loginForm, regForm, mainPage, sendForm, passwordForm, deleteForm, adminPage };