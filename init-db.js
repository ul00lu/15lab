
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { Client, escapeIdentifier } = require('pg');
const { pool, config } = require('./db');

async function main() {
 
  const client = new Client({ ...config, database: 'postgres' });
  await client.connect();
  const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.database]);
  if (found.rowCount === 0) {
    await client.query(`CREATE DATABASE ${escapeIdentifier(config.database)}`);
    console.log(`База ${config.database} создана`);
  }
  await client.end();

 
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  console.log('Таблица users готова');

  
  const login = process.env.ADMIN_LOGIN || 'admin1';
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('Укажите ADMIN_PASSWORD в файле .env');
  const result = await pool.query(
    `INSERT INTO users (login, password, is_admin) VALUES ($1, $2, TRUE)
     ON CONFLICT (login) DO NOTHING`,
    [login, await bcrypt.hash(password, 10)]
  );
  console.log(result.rowCount ? `Администратор ${login} создан` : `Логин ${login} уже есть, не меняю`);
}

main()
  .catch((err) => {
    console.error('Ошибка:', err.message || err.code);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
