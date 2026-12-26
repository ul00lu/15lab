const path = require('node:path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { pool } = require('./db');
const views = require('./views');

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax' },
}));

const isValidName = (s) => /^[A-Za-z0-9]{6,50}$/.test(s);

function parseMoney(value) {
  const s = field(value).trim().replace(',', '.');
  return /^\d{1,8}(\.\d{1,2})?$/.test(s) ? s : null;
}

function field(value) {
  return typeof value === 'string' ? value : '';
}

function fail(res, text, href) {
  res.status(400).send(views.message('Ошибка', text, href, 'Назад'));
}

async function requireAuth(req, res, next) {
  if (req.session.userId) {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.userId]);
    if (rows[0]) {
      req.user = rows[0];
      return next();
    }
  }
  res.status(401).send(views.message('Необходима авторизация', 'Сначала войдите в систему.', '/', 'Вход'));
}

function requireAdmin(req, res, next) {
  if (req.user.is_admin) return next();
  res.status(403).send(views.message('Нет доступа', 'Страница только для администратора.', '/main', 'В главное меню'));
}

app.get('/reg', (req, res) => res.send(views.regForm()));

app.post('/reg', async (req, res) => {
  const login = field(req.body.login);
  const password = field(req.body.password);

  if (!isValidName(login) || !isValidName(password)) {
    return fail(res, 'Логин и пароль: только английские буквы и цифры, от 6 до 50 символов.', '/reg');
  }
  if (password !== field(req.body.password2)) {
    return fail(res, 'Пароли не совпадают.', '/reg');
  }

  try {
    await pool.query('INSERT INTO users (login, password) VALUES ($1, $2)',
      [login, await bcrypt.hash(password, 10)]);
  } catch (err) {
    if (err.code === '23505') return fail(res, 'Такой логин уже занят.', '/reg');
    throw err;
  }
  res.send(views.message('Готово', 'Пользователь зарегистрирован.', '/', 'Вход'));
});

app.get('/', (req, res) => (req.session.userId ? res.redirect('/main') : res.send(views.loginForm())));

app.post('/login', async (req, res) => {
  const { rows } = await pool.query('SELECT id, password FROM users WHERE login = $1', [field(req.body.login)]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(field(req.body.password), user.password))) {
    return fail(res, 'Неверный логин или пароль.', '/');
  }
  req.session.regenerate((err) => {
    if (err) throw err;
    req.session.userId = user.id;
    req.session.save(() => res.redirect('/main'));
  });
});

app.all('/exit', (req, res) => req.session.destroy(() => res.redirect('/')));

app.get('/main', requireAuth, (req, res) => res.send(views.mainPage(req.user)));

app.get('/send', requireAuth, (req, res) => res.send(views.sendForm()));

app.post('/send', requireAuth, async (req, res) => {
  const receiver = field(req.body.receiver).trim();
  const sum = parseMoney(req.body.sum);

  if (sum === null || Number(sum) <= 0) {
    return fail(res, 'Сумма должна быть положительным числом, максимум 2 знака после запятой.', '/send');
  }
  if (receiver === req.user.login) return fail(res, 'Нельзя перевести самому себе.', '/send');

  const client = await pool.connect();
  let error = null;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, login FROM users WHERE id = $1 OR login = $2 ORDER BY id FOR UPDATE',
      [req.user.id, receiver]);
    const target = rows.find((u) => u.login === receiver);

    if (!target) {
      error = 'Получатель не найден.';
    } else {
      const debit = await client.query(
        'UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1',
        [sum, req.user.id]);
      if (debit.rowCount === 0) error = 'Недостаточно средств.';
      else await client.query('UPDATE users SET balance = balance + $1 WHERE id = $2', [sum, target.id]);
    }
    await client.query(error ? 'ROLLBACK' : 'COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code !== '22003') throw err;
    error = 'Баланс получателя превысит допустимый максимум.';
  } finally {
    client.release();
  }

  if (error) return fail(res, error, '/send');
  res.send(views.message('Перевод выполнен', `${receiver} получил ${sum} у. е.`, '/main', 'В главное меню'));
});

app.get('/password', requireAuth, (req, res) => res.send(views.passwordForm()));

app.post('/password', requireAuth, async (req, res) => {
  const password = field(req.body.password);
  if (!(await bcrypt.compare(field(req.body.old), req.user.password))) {
    return fail(res, 'Старый пароль указан неверно.', '/password');
  }
  if (!isValidName(password)) {
    return fail(res, 'Новый пароль: только английские буквы и цифры, от 6 до 50 символов.', '/password');
  }
  if (password !== field(req.body.password2)) return fail(res, 'Новые пароли не совпадают.', '/password');

  await pool.query('UPDATE users SET password = $1 WHERE id = $2', [await bcrypt.hash(password, 10), req.user.id]);
  res.send(views.message('Готово', 'Пароль изменён.', '/main', 'В главное меню'));
});

app.get('/delete', requireAuth, (req, res) => res.send(views.deleteForm()));

app.post('/delete', requireAuth, async (req, res) => {
  if (req.user.is_admin) return fail(res, 'Администратора удалить нельзя.', '/main');
  if (!(await bcrypt.compare(field(req.body.password), req.user.password))) {
    return fail(res, 'Пароль указан неверно.', '/delete');
  }
  await pool.query('DELETE FROM users WHERE id = $1', [req.user.id]);
  req.session.destroy(() => res.send(views.message('Готово', 'Аккаунт удалён.', '/', 'На главную')));
});

app.get('/admin', requireAuth, requireAdmin, async (req, res) => {
  const { rows } = await pool.query('SELECT login, balance, is_admin FROM users ORDER BY id');
  res.send(views.adminPage(rows));
});

app.post('/admin/set', requireAuth, requireAdmin, async (req, res) => {
  const balance = parseMoney(req.body.balance);
  if (balance === null) return fail(res, 'Баланс должен быть числом не меньше 0.', '/admin');
  await pool.query('UPDATE users SET balance = $1 WHERE login = $2', [balance, field(req.body.user)]);
  res.redirect('/admin');
});

app.post('/admin/delete', requireAuth, requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM users WHERE login = $1 AND NOT is_admin', [field(req.body.user)]);
  res.redirect('/admin');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(views.message('Ошибка сервера', 'Подробности в консоли сервера.', '/', 'На главную'));
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Сайт запущен: http://localhost:${port}`));