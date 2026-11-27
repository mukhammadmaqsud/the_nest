import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => readFileSync(join(repoRoot, relativePath), 'utf8');

const app = read('src/App.tsx');
const authStore = read('src/store/useAuthStore.ts');
const coreViews = read('backend/core/views.py');

// The pause gate must unlock for teachers only through the backend-provided flag
// (or the staff/owner escape hatches), never through client-side guessing.
assert.match(app, /if \(user\.teacherModeEnabled\) return false;/);
assert.match(app, /if \(user\.isStaff \|\| \(user as any\)\.is_staff\) return false;/);
assert.match(authStore, /teacherModeEnabled\?: boolean/);

// user_data() is the single source of the user payload (login, refresh, /me, session),
// so it must carry the flag for every session-shaped response.
assert.match(coreViews, /'teacherModeEnabled': settings\.TEACHER_MODE_ENABLED/);
assert.match(coreViews, /response = Response\(\{'user': user_data\(user\), 'accessToken': str\(token\.access_token\)\}\)/);
assert.match(coreViews, /return Response\(user_data\(request\.user\)/);

// Teacher module must format dates through the shared i18n helper (DESIGN.md: no raw locale dates).
for (const file of [
  'src/modules/teacher/TeacherDashboard.tsx',
  'src/modules/teacher/TeacherGroups.tsx',
  'src/modules/teacher/TeacherGroupDetail.tsx',
  'src/modules/teacher/TeacherSubmissions.tsx',
]) {
  const source = read(file);
  assert.ok(!source.includes('toLocaleDateString'), `${file} must use formatDate from @/i18n`);
}

console.log('teacher gate: OK');
