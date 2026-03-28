import { execSync } from 'child_process';
import { writeFileSync } from 'fs';

try {
  const out = execSync('npx vite build', { encoding: 'utf-8' });
  writeFileSync('debug.txt', out);
} catch (e) {
  writeFileSync('debug.txt', e.stdout + '\n' + e.stderr + '\n' + e.message);
}
