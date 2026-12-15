// Windows demo only. Use XAMPP's binaries, never its data folder or service.
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:net';

export const secret = () => randomBytes(32).toString('hex');
export function available(port) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}

export async function database(home, port) {
  await available(port);
  const mysql = process.env.DEMO_MYSQL || 'E:/xampp/mysql';
  const bin = file => join(mysql, 'bin', file + '.exe');
  const data = join(home, 'db');
  const init = join(home, 'init.sql');
  const first = !existsSync(join(data, 'mysql'));
  mkdirSync(home, { recursive: true });
  const pass = secret();
  // Provision an isolated local database without registering a Windows service.
  if (first) {
    execFileSync(bin('mysql_install_db'), ['--datadir=' + data, '--password=' + secret(),
      '--port=' + port, '--silent'], { cwd: home, stdio: 'ignore', windowsHide: true });
  }
  const commands = [];
  if (!existsSync(join(home, 'schema-v1'))) {
    for (const file of ['database.sql', 'database-phase2.sql']) {
      const schema = readFileSync(new URL(file, import.meta.url), 'utf8');
      commands.push(schema.replace(/^--.*$/gm, '').replace(/\s+/g, ' ').trim().replaceAll('; ', ';\n'));
    }
  }
  commands.push("DROP USER IF EXISTS 'bridge'@'127.0.0.1';",
    "CREATE USER 'bridge'@'127.0.0.1' IDENTIFIED BY '" + pass + "';",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON fooddonate.* TO 'bridge'@'127.0.0.1';");
  const shutdownKey = secret();
  commands.push("DROP USER IF EXISTS 'bridge_stop'@'127.0.0.1';",
    "CREATE USER 'bridge_stop'@'127.0.0.1' IDENTIFIED BY '" + shutdownKey + "';",
    "GRANT SHUTDOWN ON *.* TO 'bridge_stop'@'127.0.0.1';");
  writeFileSync(init, commands.join('\n') + '\n', { mode: 0o600 });
  const db = spawn(bin('mysqld'), ['--no-defaults', '--basedir=' + mysql, '--datadir=' + data,
    '--bind-address=127.0.0.1', '--port=' + port, '--skip-name-resolve', '--local-infile=0',
    '--init-file=' + init, '--log-error=' + join(home, 'database.log'), '--innodb-buffer-pool-size=64M'],
    { cwd: home, windowsHide: true, stdio: 'ignore' });
  const env = { DB_HOST: '127.0.0.1', DB_PORT: String(port), DB_NAME: 'fooddonate',
    DB_USER: 'bridge', DB_PASSWORD: pass, JWT_SECRET: secret() };
  try {
    for (let attempt = 0; attempt < 60 && db.exitCode === null; attempt++) {
      await sleep(500);
      try {
        execFileSync(bin('mysql'), ['--no-defaults', '--protocol=TCP', '--host=127.0.0.1',
          '--port=' + port, '--user=bridge', '--connect-timeout=2', 'fooddonate',
          '-e', 'SELECT agent_id,taken_by FROM donations LIMIT 0'], {
          env: { ...process.env, MYSQL_PWD: pass }, windowsHide: true, stdio: 'ignore', timeout: 3500 });
        writeFileSync(join(home, 'schema-v1'), 'FoodBridge schema initialized\n');
        const stop = () => {
          if (db.exitCode !== null) return;
          try {
            execFileSync(bin('mysqladmin'), ['--no-defaults', '--protocol=TCP', '--host=127.0.0.1',
              '--port=' + port, '--user=bridge_stop', 'shutdown'], {
              env: { ...process.env, MYSQL_PWD: shutdownKey }, windowsHide: true, stdio: 'ignore', timeout: 15000 });
          } catch { db.kill(); }
        };
        return { db, env, stop };
      } catch { /* InnoDB may still be starting. */ }
    }
    db.kill();
    throw new Error('Database startup failed. Check the local database.log.');
  } finally {
    unlinkSync(init);
  }
}
