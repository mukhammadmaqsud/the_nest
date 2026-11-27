import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => readFileSync(join(repoRoot, relativePath), 'utf8');

const settings = read('backend/config/settings.py');
const coreViews = read('backend/core/views.py');
const urls = read('backend/config/urls.py');
const hook = read('src/lib/siteFlags.ts');
const notice = read('src/components/BuildNotice.tsx');
const marketplace = read('src/modules/marketplace/MarketplacePage.tsx');
const workspace = read('src/modules/workspace/WorkspaceHome.tsx');

// The gate is a deployment decision: it must come from BUILD_NOTICE on the server,
// with staff/owner nicknames exempt, and never from a client-side allowlist.
assert.match(settings, /BUILD_NOTICE = os\.getenv\('BUILD_NOTICE', '0'\) == '1'/);
assert.match(settings, /BUILD_NOTICE_NICKNAMES = \{value\.casefold\(\) for value in env_list\('BUILD_NOTICE_NICKNAMES', 'mukhammadmaqsud,muhammadmaqsud'\)\}/);
assert.match(coreViews, /'buildNotice': settings\.BUILD_NOTICE and not allowed/);
assert.match(coreViews, /allowed = request\.user\.is_staff or nickname in settings\.BUILD_NOTICE_NICKNAMES/);
assert.match(urls, /path\('api\/site\/flags\/', views\.site_flags\)/);
assert.ok(!/mukhammadmaqsud/.test(hook), 'the frontend must not hardcode the exemption list');
assert.match(hook, /api<SiteFlags>\('\/site\/flags\/'\)/);

// Both learning areas are replaced entirely by the notice, so no catalogue data renders behind it.
for (const [name, source] of [['MarketplacePage', marketplace], ['WorkspaceHome', workspace]]) {
  assert.match(source, /const buildNotice = useBuildNotice\(\);/, `${name} reads the server flag`);
  assert.match(source, /if \(buildNotice\) return <BuildNotice \/>;/, `${name} blocks the page`);
}
assert.match(marketplace, /if \(buildNotice\) return <BuildNotice \/>;\n  return \(\n    <div/);

for (const key of ['buildNotice.title', 'buildNotice.body', 'buildNotice.home']) {
  for (const file of ['src/i18n/uz.json', 'src/i18n/en.json']) {
    assert.ok(read(file).includes(`"${key}"`), `${file} defines ${key}`);
  }
  assert.ok(notice.includes(`t('${key}')`), `the notice renders ${key}`);
}

// The free Render plan has no shell, so seeding must stay reachable through the owner console,
// with the destructive path behind a confirmation.
const ownerAdmin = read('backend/core/owner_admin.py');
const consoleTemplate = read('backend/core/templates/owner_console/showcase.html');
assert.match(ownerAdmin, /path\('showcase\/', self\.admin_view\(self\.showcase\), name='showcase'\)/);
assert.match(ownerAdmin, /call_command\('seed_showcase', teacher=teacher, student='' if cleaning else student, clean=cleaning/);
assert.match(ownerAdmin, /\(cleaning and not request\.POST\.get\('confirm'\)\)/);
assert.equal((consoleTemplate.match(/\{% csrf_token %\}/g) || []).length, 2, 'both console forms are CSRF-protected');

console.log('build notice gate: OK');
