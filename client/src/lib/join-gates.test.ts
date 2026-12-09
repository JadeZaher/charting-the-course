import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  joinGateMessage,
  joinReturnPath,
  joinTargetEcosystemId,
  quizForJoin,
  quizResultsContinuePath,
  type JoinGates,
} from './join-gates';

test('quizForJoin encodes id, safe returnTo, and optional ecosystemId', () => {
  assert.equal(quizForJoin('q1', '/ethos/e1'), '/quiz/take/q1?returnTo=%2Fethos%2Fe1');
  assert.equal(
    quizForJoin('q1', '/domains/d1', 'eco-1'),
    '/quiz/take/q1?returnTo=%2Fdomains%2Fd1&ecosystem=eco-1',
  );
  assert.equal(
    quizForJoin('q1', '/domains/d1', '   '),
    '/quiz/take/q1?returnTo=%2Fdomains%2Fd1',
  );
  assert.equal(
    quizForJoin('q1', 'https://evil.test', 'eco 2'),
    '/quiz/take/q1?returnTo=%2Fwelcome%2Fconsent&ecosystem=eco%202',
  );
});

test('joinReturnPath rejects external or quiz/login loop targets and preserves valid query/hash', () => {
  assert.equal(joinReturnPath('?returnTo=%2Fdomains%2Fd1%3Ftab%3Delements%23join'), '/domains/d1?tab=elements#join');
  assert.equal(joinReturnPath('?returnTo=%2Fwelcome%2Fconsent'), '/welcome/consent');
  assert.equal(joinReturnPath('?returnTo=https%3A%2F%2Fevil.test'), '/my-quiz-history');
  assert.equal(joinReturnPath('?returnTo=%2F%2Fevil.test'), '/my-quiz-history');
  assert.equal(joinReturnPath('?returnTo=%2Flogin%3Fredirect%3D%2F'), '/my-quiz-history');
  assert.equal(joinReturnPath('?returnTo=%2Fquiz%2Ftake%2Fq1'), '/my-quiz-history');
  assert.equal(joinReturnPath('?returnTo=%2Fquiz%2Fresults%2Fr1'), '/my-quiz-history');
  assert.equal(joinReturnPath('', '/welcome/consent'), '/welcome/consent');
});

test('joinTargetEcosystemId safely extracts non-blank ecosystem query parameter', () => {
  assert.equal(joinTargetEcosystemId('?returnTo=%2Fdomains%2Fd1&ecosystem=eco-1'), 'eco-1');
  assert.equal(joinTargetEcosystemId('ecosystem=eco-2'), 'eco-2');
  assert.equal(joinTargetEcosystemId('?ecosystem=%20%20eco-3%20'), 'eco-3');
  assert.equal(joinTargetEcosystemId('?ecosystem='), undefined);
  assert.equal(joinTargetEcosystemId('?ecosystem=%20%20'), undefined);
  assert.equal(joinTargetEcosystemId('?returnTo=%2Fdomains%2Fd1'), undefined);
  assert.equal(joinTargetEcosystemId(''), undefined);
});

test('quizResultsContinuePath adds joinedQuiz=1 when autoJoin is enabled without corrupting existing query parameters', () => {
  assert.equal(quizResultsContinuePath('/domains/d1', false), '/domains/d1');
  assert.equal(quizResultsContinuePath('/domains/d1'), '/domains/d1');
  assert.equal(quizResultsContinuePath('/domains/d1', true), '/domains/d1?joinedQuiz=1');
  assert.equal(quizResultsContinuePath('/domains/d1?tab=overview#top', true), '/domains/d1?tab=overview&joinedQuiz=1#top');
  assert.equal(quizResultsContinuePath('/welcome/consent', true), '/welcome/consent?joinedQuiz=1');
  assert.equal(quizResultsContinuePath('/welcome/consent?from=signup&joinedQuiz=0', true), '/welcome/consent?from=signup&joinedQuiz=1');
  assert.equal(quizResultsContinuePath('/my-quiz-history', true), '/my-quiz-history');
  assert.equal(quizResultsContinuePath('https://evil.test', true), '/my-quiz-history');
  assert.equal(quizResultsContinuePath('/quiz/take/q1', true), '/my-quiz-history');
});

test('joinGateMessage reflects every join gate status accurately', () => {
  const base: JoinGates = {
    target_type: 'domain',
    target_id: 'd1',
    eligible: true,
    status: 'ready',
    required_quizzes: [],
    required_agreements: [],
  };
  assert.match(joinGateMessage(base), /No entry quiz is configured/);
  assert.match(
    joinGateMessage({
      ...base,
      required_quizzes: [{ id: 'q1', title: 'Entry', scope_type: 'domain', scope_id: 'd1', status: 'passed', href: '/quiz/take/q1' }],
    }),
    /Your entry quiz requirements are complete/,
  );
  assert.match(
    joinGateMessage({ ...base, eligible: false, status: 'quiz_unavailable' }),
    /cannot be skipped/,
  );
  assert.match(
    joinGateMessage({
      ...base,
      eligible: false,
      status: 'quiz_required',
      required_quizzes: [{ id: 'q1', title: 'Entry', scope_type: 'domain', scope_id: 'd1', completion_mode: 'graded', status: 'required', href: '/quiz/take/q1' }],
    }),
    /graded by the server/,
  );
  assert.match(
    joinGateMessage({
      ...base,
      eligible: false,
      status: 'quiz_required',
      required_quizzes: [{ id: 'q2', title: 'Readiness', scope_type: 'domain', scope_id: 'd1', completion_mode: 'completion', status: 'required', href: '/quiz/take/q2' }],
    }),
    /without grading personal preferences/,
  );
  assert.match(
    joinGateMessage({ ...base, eligible: false, status: 'agreement_consent_required' }),
    /personally consent/,
  );
});
