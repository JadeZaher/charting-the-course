import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommunityPreviewUrl,
  buildEcosystemInviteUrl,
  createEcosystemEntryHref,
  ECOSYSTEM_LAUNCH_TEMPLATES,
  founderLaunchSteps,
} from './ecosystem-invite';
import { safeRedirect } from './post-login-redirect';
import { signupEcosystemId } from './signup-ecosystem';

const ECO_ID = '3f2b8c1e-6d4a-4b7e-9a1c-2e5f8d0b7c64';

test('buildEcosystemInviteUrl trims trailing slashes, encodes params, and round-trips through login helpers', () => {
  const url = buildEcosystemInviteUrl('https://neos.primusneo.com///', ECO_ID);
  assert.equal(
    url,
    `https://neos.primusneo.com/login?ecosystem=${encodeURIComponent(ECO_ID)}&redirect=${encodeURIComponent(`/ethos/${ECO_ID}`)}`,
  );

  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/login');
  assert.equal(signupEcosystemId(parsed.search), ECO_ID);
  assert.equal(safeRedirect(parsed.searchParams.get('redirect')), `/ethos/${ECO_ID}`);

  const special = buildEcosystemInviteUrl('https://neos.example/', 'eco/one two');
  assert.equal(
    special,
    'https://neos.example/login?ecosystem=eco%2Fone%20two&redirect=%2Fethos%2Feco%2Fone%20two',
  );
});

test('buildCommunityPreviewUrl trims trailing slashes and encodes the ecosystem id', () => {
  assert.equal(
    buildCommunityPreviewUrl('https://neos.primusneo.com/', ECO_ID),
    `https://neos.primusneo.com/communities/${ECO_ID}`,
  );
  assert.equal(
    buildCommunityPreviewUrl('https://neos.primusneo.com///', 'space 1/2'),
    'https://neos.primusneo.com/communities/space%201%2F2',
  );
});

test('createEcosystemEntryHref branches on authentication and passes safeRedirect', () => {
  assert.equal(createEcosystemEntryHref(true), '/ecosystems/new');
  const signedOutHref = createEcosystemEntryHref(false);
  assert.equal(signedOutHref, '/login?redirect=%2Fecosystems%2Fnew');
  const query = signedOutHref.slice(signedOutHref.indexOf('?'));
  assert.equal(safeRedirect(new URLSearchParams(query).get('redirect')), '/ecosystems/new');
});

test('ECOSYSTEM_LAUNCH_TEMPLATES provides the four presets with public defaults', () => {
  assert.equal(ECOSYSTEM_LAUNCH_TEMPLATES.length, 4);
  assert.deepEqual(
    ECOSYSTEM_LAUNCH_TEMPLATES.map((t) => t.label),
    [
      'Community / Residency',
      'Cooperative / Studio',
      'Research / Protocol Circle',
      'Local Mutual Aid',
    ],
  );
  const ids = new Set(ECOSYSTEM_LAUNCH_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 4);
  for (const template of ECOSYSTEM_LAUNCH_TEMPLATES) {
    assert.ok(template.tags.includes(','), `${template.id} should provide comma-separated tags`);
    assert.ok(template.governanceSummary.trim().length > 20, `${template.id} needs a governance summary`);
    assert.equal(template.defaultVisibility, 'public');
  }
});

test('founderLaunchSteps builds the four steps and marks completion from live state', () => {
  const initial = founderLaunchSteps({
    ecosystemId: ECO_ID,
    hasDescription: false,
    hasActiveAgreement: false,
    hasJourneyOrQuiz: false,
    memberCount: 1,
  });

  assert.deepEqual(
    initial.map((s) => ({ id: s.id, complete: s.complete, href: s.href })),
    [
      { id: 'define-purpose', complete: false, href: `/ecosystems/${ECO_ID}/edit` },
      { id: 'membership-agreement', complete: false, href: `/agreements/new?ecosystem=${ECO_ID}` },
      { id: 'onboarding-path', complete: false, href: `/quiz/manage?ecosystem=${ECO_ID}` },
      { id: 'invite-members', complete: false, href: `/ethos/${ECO_ID}` },
    ],
  );

  for (const step of initial) {
    assert.ok(step.title.trim().length > 0);
    assert.ok(step.actionLabel.trim().length > 0);
  }

  const zeroMembers = founderLaunchSteps({
    ecosystemId: ECO_ID,
    hasDescription: true,
    hasActiveAgreement: false,
    hasJourneyOrQuiz: true,
    memberCount: 0,
  });
  assert.equal(zeroMembers[0].complete, true);
  assert.equal(zeroMembers[1].complete, false);
  assert.equal(zeroMembers[2].complete, true);
  assert.equal(zeroMembers[3].complete, false);

  const launched = founderLaunchSteps({
    ecosystemId: ECO_ID,
    hasDescription: true,
    hasActiveAgreement: true,
    hasJourneyOrQuiz: true,
    memberCount: 2,
  });
  assert.equal(launched.every((s) => s.complete), true);
});
