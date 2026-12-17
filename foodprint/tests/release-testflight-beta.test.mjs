import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyTesterInvitationError, verifyAssignedBuild } from '../scripts/ci/release-testflight-beta.mjs';

test('group verification distinguishes external review from assignment and checks the exact build', async () => {
  const api = { request: async path => path.includes('buildBetaDetails')
    ? {data:{attributes:{internalBuildState:'IN_BETA_TESTING', externalBuildState:'READY_FOR_BETA_SUBMISSION'}}}
    : {data:[{type:'builds',id:'new'},...(path.includes('/internal/')?[{type:'builds',id:'old'}]:[])]} };
  const verified = await verifyAssignedBuild(api, 'new', 'internal', 'external', 'detail');
  assert.equal(verified.buildAssignedToExternalGroup, true);
  assert.equal(verified.buildAssignedToInternalGroup, true);
  assert.equal(verified.externalBuildState, 'READY_FOR_BETA_SUBMISSION');
  await assert.rejects(verifyAssignedBuild(api, 'old', 'internal', 'external', 'detail'), /both testing groups/);
});

test('accepts Apple invitation conflicts that mean access already exists', () => {
  assert.equal(
    classifyTesterInvitationError(new Error('Apple API returned 409 (STATE_ERROR.TESTER_INVITE.ALREADY_ACCEPTED).')),
    'already-accepted',
  );
});

test('keeps the first-review deferral separate from an accepted invitation', () => {
  assert.equal(
    classifyTesterInvitationError(new Error('STATE_ERROR.TESTER_INVITE.NO_INSTALLABLE_BUILDS')),
    'deferred',
  );
  assert.equal(classifyTesterInvitationError(new Error('A different Apple error')), null);
});
