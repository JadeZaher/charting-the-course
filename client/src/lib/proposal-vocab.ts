// Proposal vocabulary — single source of truth for type, phase, lifecycle-action and gate copy.
// Which moves exist is the server's (`allowed_next`); see pages/governance/AGENTS.md "Lifecycle actions".

export const PROPOSAL_TYPES = ['policy', 'operational', 'structural', 'resource'] as const;

export type ProposalType = (typeof PROPOSAL_TYPES)[number];

const PROPOSAL_TYPE_LABELS: Record<ProposalType, string> = {
  policy: 'Policy',
  operational: 'Operational',
  structural: 'Structural',
  resource: 'Resource',
};

/** Select/filter options for the Proposal type field, typed to ProposalType. */
export const PROPOSAL_TYPE_OPTIONS: { value: ProposalType; label: string }[] =
  PROPOSAL_TYPES.map((value) => ({ value, label: PROPOSAL_TYPE_LABELS[value] }));

/** The decision modes the engine applies (api/proposals.py DECISION_TYPES). */
export const DECISION_TYPE_OPTIONS = [
  { value: 'consent', label: 'Consent', hint: 'Passes when enough members take a position and nobody objects.' },
  { value: 'consensus', label: 'Consensus', hint: 'Like consent, but nobody may stand aside: every position must be consent.' },
  { value: 'rough_consensus', label: 'Rough Consensus — RFC 7282', hint: 'Every objection is explicitly addressed; a non-author caller declares rough consensus with a 48h confirmation window.' },
] as const;

const PROPOSAL_PHASE_LABELS: Record<string, string> = {
  draft: 'Draft',
  advice: 'Advice',
  consent: 'Consent',
  test: 'Test',
  ratified: 'Ratified',
  withdrawn: 'Withdrawn',
};

/** Human label for a proposal status; unknown values pass through unchanged. */
export function proposalPhaseLabel(status: string): string {
  return PROPOSAL_PHASE_LABELS[status] ?? status;
}

const POSITION_LABELS: Record<string, string> = {
  consent: 'Consent',
  stand_aside: 'Stand aside',
  object: 'Object',
  withdrawn: 'Withdrawn',
};

/** Human label for a consent position ('objection' is the assistant's spelling of 'object'). */
export function positionLabel(position: string | null | undefined): string {
  const key = (position ?? '').trim().toLowerCase();
  return POSITION_LABELS[key === 'objection' ? 'object' : key] ?? (position || '-');
}

/** A manual move the server offers the caller (ProposalDetail.allowed_next). */
export interface ProposalMove {
  to: string;
  ready: boolean;
  gate?: string | null;
  note_required?: boolean;
  steward_only?: boolean;
  /** Listed to show who decides, never as a button: the author cannot confirm their own ratification,
   *  and a steward cannot close someone else's advice before its deadline. */
  blocked?: 'needs_another_steward' | 'proposer_closes_advice' | null;
}

/** Button label for a manual move. The trailing ellipsis marks a confirmation step. */
export const PROPOSAL_TRANSITION_LABELS: Record<string, string> = {
  advice: 'Open for advice',
  consent: 'Close advice and move to consent',
  test: 'Start the test period',
  ratified: 'Confirm ratification…',
  withdrawn: 'Withdraw proposal…',
  revise: 'Send back for revision…',
};

/** How each offered move is drawn: a direct button, one behind a dialog, or the withdraw dialog. */
export function groupProposalMoves(moves: readonly ProposalMove[] | null | undefined): {
  forward: ProposalMove[];
  ratify: ProposalMove | null;
  /** The gate is met but the caller wrote the proposal: say "Another steward needs to confirm this". */
  ratifyNeedsAnotherSteward: boolean;
  /** A steward who did not write it, before the advice deadline: say the proposer closes advice (gate met or not). */
  proposerClosesAdvice: boolean;
  revise: ProposalMove | null;
  withdraw: ProposalMove | null;
} {
  const ready = (moves ?? []).filter((move) => move.ready);
  return {
    // Forward moves whose gate is met, that need no dialog and that the caller may make now.
    forward: ready.filter((move) => !move.note_required && !move.steward_only && !move.blocked && move.to !== 'withdrawn'),
    ratify: ready.find((move) => move.to === 'ratified' && !move.blocked) ?? null,
    ratifyNeedsAnotherSteward: ready.some((move) => move.to === 'ratified' && move.blocked === 'needs_another_steward'),
    proposerClosesAdvice: (moves ?? []).some((move) => move.to === 'consent' && move.blocked === 'proposer_closes_advice'),
    revise: ready.find((move) => move.note_required) ?? null,
    withdraw: ready.find((move) => move.to === 'withdrawn') ?? null,
  };
}

const PROPOSAL_PHASE_ANNOUNCEMENTS: Record<string, string> = {
  advice: 'Members can now give advice.',
  consent: 'Members can now record whether they consent, stand aside or object.',
  test: 'The proposal is now being tried in practice.',
  ratified: 'A steward confirmed the outcome. It enters the agreement registry once a steward registers it.',
  withdrawn: 'It stays in the record but is no longer active.',
};

/** Toast copy naming the phase a proposal is now in (after any automatic advance). */
export function proposalPhaseAnnouncement(status: string, previousStatus?: string): { title: string; description: string } {
  if (status === 'advice' && (previousStatus === 'consent' || previousStatus === 'test')) {
    return {
      title: 'Sent back for revision',
      description: 'A new version is open for advice. Earlier positions stay in the record.',
    };
  }
  return {
    title: status === 'withdrawn' ? 'Proposal withdrawn' : `Status changed to ${proposalPhaseLabel(status)}`,
    description: PROPOSAL_PHASE_ANNOUNCEMENTS[status] ?? '',
  };
}

/** What the ACT gate engine reports after advice, consent, a test report or a status change (api/proposals.py). */
export interface ActOutcome {
  /** Automatic moves in order, e.g. ['consent->test']. */
  auto_transitions?: readonly string[] | null;
  /** Set when a move reached ratified and minted a decision record. */
  decision_record_id?: string | null;
}

/** The ACT step whose gate was met when a proposal left each status. */
const COMPLETED_STEPS: Record<string, string> = {
  advice: 'the advice round',
  consent: 'the consent round',
  test: 'the test period',
};

/** Toast explaining an automatic ACT advance, or null when the proposal stayed in its phase. */
export function announceActOutcome(outcome: ActOutcome): { title: string; description: string } | null {
  const moves = (outcome.auto_transitions ?? [])
    .map((transition) => transition.split('->'))
    .filter((parts): parts is [string, string] => parts.length === 2 && parts.every(Boolean));
  if (moves.length === 0) return null;

  const finalStatus = moves[moves.length - 1][1];
  const steps = moves.map(([from]) => COMPLETED_STEPS[from]).filter(Boolean);
  const sentences = [
    steps.length ? `${capitalize(joinWords(steps))} ${steps.length > 1 ? 'are' : 'is'} complete.` : '',
    PROPOSAL_PHASE_ANNOUNCEMENTS[finalStatus] ?? '',
    finalStatus === 'ratified' && outcome.decision_record_id ? 'A decision record was created.' : '',
  ];
  return {
    title: finalStatus === 'ratified' ? 'Proposal ratified' : `Proposal moved to ${proposalPhaseLabel(finalStatus)}`,
    description: sentences.filter(Boolean).join(' '),
  };
}

/** The consent gate as the engine reports it (gates.consent). */
export interface ConsentGateView {
  required: boolean;
  quorum?: number | null;
  quorum_source?: string | null;
  mode?: string | null;
  positions?: number;
  consented?: number;
  outstanding?: number;
}

/** Plain words for how many members a consent round needs and where that number comes from. */
export function quorumExplanation(gate: ConsentGateView, governingTitle?: string | null): string {
  if (!gate.required) return 'No consent round is required.';
  if (gate.mode === 'rough_consensus') {
    return 'Rough Consensus (RFC 7282): every objection must be addressed, followed by a non-author call and 48h confirmation window.';
  }
  const consensus = gate.mode === 'consensus' ? ' Consensus: every position must be consent.' : '';
  if (gate.quorum_source === 'all_members') {
    return 'Needs every member who takes part to consent (nobody set a smaller number).';
  }
  const count = gate.quorum ?? 1;
  const needs = gate.consented !== undefined
    ? `Needs ${count} member${count === 1 ? '' : 's'} to consent`
    : `Needs ${count} position${count === 1 ? '' : 's'}`;
  const source = gate.quorum_source === 'agreement'
    ? governingTitle ? `, set by the governing agreement “${governingTitle}”` : ', declared on this agreement'
    : gate.quorum_source === 'proposal'
      ? ', declared on this proposal'
      : ' (the usual number, since nobody set one)';
  return `${needs}${source}, and no open objection.${consensus}`;
}

/** The advice-close prompt for whoever may close advice once its gate is met, in the bell's words (server ADVICE_*_PROMPT).
 *  Only the proposer is told "You decide"; a steward reaches it after the deadline (owner decision 2026-11-01). */
export function adviceClosePrompt(input: {
  status: string;
  adviceGate: { met: boolean; deadline?: string | null; deadline_passed?: boolean } | null | undefined;
  canClose: boolean;
  isProposer: boolean;
  proposer?: string | null;
}): { tone: 'due' | 'ready'; title: string; body: string } | null {
  if (input.status !== 'advice' || !input.canClose || !input.adviceGate?.met) return null;
  if (!input.isProposer) {
    return input.adviceGate.deadline_passed
      ? {
          tone: 'due',
          title: 'Advice deadline passed: close advice for the proposer?',
          body: `${input.proposer || 'The proposer'} has not closed advice and the deadline has passed, so as a steward you can close it for them.`,
        }
      : {
          tone: 'ready',
          title: 'Close advice and move to consent: enough advice is in',
          body: 'As a steward you can close advice here; nothing moves by itself. Then members record whether they consent, stand aside or object.',
        };
  }
  if (input.adviceGate.deadline_passed) {
    return {
      tone: 'due',
      title: 'Advice deadline passed: move to consent?',
      body: 'Nothing moves by itself. Close advice when you have taken in what you need, or keep it open a little longer.',
    };
  }
  return {
    tone: 'ready',
    title: 'Close advice and move to consent: enough advice is in',
    body: 'You decide when advice closes; nothing moves by itself. Then members record whether they consent, stand aside or object.',
  };
}

/** What a steward who did not write it is told while advice is the proposer's to close (server advice_close_refusal). */
export function proposerClosesAdviceNote(input: { proposer: string | null | undefined; deadlineLabel: string | null | undefined }): string {
  const who = input.proposer ? `The proposer, ${input.proposer},` : 'The proposer';
  return input.deadlineLabel
    ? `${who} closes advice. You can close it after the deadline (${input.deadlineLabel}) if they haven't.`
    : `${who} closes advice. There is no advice deadline, so only they can close it.`;
}

/** "Mo", "Mo or Sol", "Ari, Mo or Sol": the people who can take the next step. */
export function joinNames(names: readonly string[], conjunction: 'or' | 'and' = 'or'): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${conjunction} ${names[names.length - 1]}`;
}

/** The participation step a phase asks of the caller; `done` once they have taken it (the page's next-action box). */
export interface PhaseAction {
  tab: string;
  cta: string;
  title: string;
  text: string;
  done: boolean;
}

/** The single participation step this phase asks of the caller, or undefined when there is none. */
export function proposalPhaseAction(input: {
  status: string;
  canConduct: boolean;
  proposer: string | null | undefined;
  /** caller_has_advised: advised in the current advice round. */
  hasAdvised: boolean;
  /** The caller's position in the latest consent record ('withdrawn' counts as none). */
  position: string | null | undefined;
  /** caller_has_reported: filed a test report on this version. */
  hasReported: boolean;
  testGateMet: boolean;
  /** Stewards who may confirm ratification, by name. */
  confirmers: readonly string[];
}): PhaseAction | undefined {
  if (!input.canConduct) return undefined;
  const needed = `Your input is needed in the ${proposalPhaseLabel(input.status)} phase`;
  const position = input.position && input.position !== 'withdrawn' ? input.position : null;
  switch (input.status) {
    case 'advice':
      return input.hasAdvised
        ? { tab: 'advice', cta: 'View advice', done: true, title: 'You advised in this round',
            text: `${input.proposer || 'The proposer'} reads the advice and decides when to close it. You can add more if something changes.` }
        : { tab: 'advice', cta: 'Share Advice', done: false, title: needed,
            text: 'This proposal is gathering advice. Your perspective shapes the final decision.' };
    case 'consent':
      return position
        ? { tab: 'consent', cta: 'Change your position', done: true, title: 'Your position is recorded',
            text: `Your position: ${positionLabel(position)}. You can change it or withdraw it while consent is open.` }
        : { tab: 'consent', cta: 'Record Your Position', done: false, title: needed,
            text: 'Record whether you consent, stand aside, or object — every position is kept distinct in the record.' };
    case 'test':
      return input.hasReported || input.testGateMet
        ? { tab: 'test', cta: 'View reports', done: true,
            title: input.hasReported ? 'You filed a test report' : 'The test evidence is in',
            text: `${joinNames(input.confirmers) || 'A steward who did not write the proposal'} can confirm the outcome.`
              + (input.hasReported ? '' : ' You can still add a report of your own.') }
        : { tab: 'test', cta: 'Submit a Test Report', done: false, title: needed,
            text: 'The proposal is being tried in practice. Report observations against the success criteria; a steward confirms the outcome.' };
    default:
      return undefined;
  }
}

/** The close-advice confirmation: the author is "you"; a steward closing it acts for the proposer. */
export function closeAdviceConfirmation(input: {
  isProposer: boolean;
  proposer: string | null | undefined;
  adviceGate: { rounds: number; required_rounds: number; deadline?: string | null; deadline_passed?: boolean };
  /** Advice entries in the current round, so the closer sees what they are closing on. */
  entries: number;
  /** The deadline as the page shows it (formatDate), when one is set. */
  deadlineLabel?: string | null;
}): { title: string; body: string[] } {
  const { adviceGate: gate } = input;
  const who = input.isProposer
    ? 'You are closing advice on your proposal.'
    : `You are closing advice for ${input.proposer || 'the proposer'}, acting as a steward for the proposer.`;
  const received = `${gate.rounds} of ${gate.required_rounds} advice round${gate.required_rounds === 1 ? '' : 's'} `
    + `${gate.required_rounds === 1 ? 'has' : 'have'} advice, with ${input.entries} piece${input.entries === 1 ? '' : 's'} of advice in this round.`;
  const deadline = input.deadlineLabel
    ? gate.deadline_passed
      ? `The advice deadline (${input.deadlineLabel}) has passed.`
      : `The advice deadline is ${input.deadlineLabel}: closing now ends advice early.`
    : 'No advice deadline was set.';
  return {
    title: 'Close advice and move to consent?',
    body: [
      who,
      `${received} ${deadline}`,
      'Members can then record whether they consent, stand aside or object. Advice opens again only if the proposal is sent back for revision.',
    ],
  };
}

/** True when recording `position` would complete the consent round now, so the proposal moves to Test at once. */
export function consentCompletesRound(input: {
  gate: { required: boolean; quorum?: number | null; positions?: number; open_objections?: number; mode?: string | null } | null | undefined;
  /** The caller's live position before this press (null when none). */
  current: string | null | undefined;
  position: string;
}): boolean {
  const { gate, current, position } = input;
  if (!gate?.required || !position || position === 'object') return false;
  if (gate.mode === 'consensus' && position !== 'consent') return false;
  const positionsAfter = (gate.positions ?? 0) + (current ? 0 : 1);
  const objectionsAfter = (gate.open_objections ?? 0) - (current === 'object' ? 1 : 0);
  return objectionsAfter <= 0 && positionsAfter >= (gate.quorum ?? 1);
}

/** The ratified banner: never claims the proposal is in force until it is registered. */
export function ratifiedBanner(registered: { title: string; agreement_id: string } | null | undefined, amending?: string | null): {
  title: string;
  body: string;
} {
  if (registered) {
    return {
      title: 'Ratified and registered',
      body: `It is in the agreement registry as “${registered.title}” (${registered.agreement_id}).`,
    };
  }
  return {
    title: 'Ratified, not yet registered',
    body: amending
      ? `A steward confirmed the outcome. It changes “${amending}” once a steward registers it; until then the agreement keeps its current text.`
      : 'A steward confirmed the outcome. It is not in the agreement registry until a steward registers it.',
  };
}

/** Why the proposal's text cannot be edited now, or null in draft/advice (api/proposals.py EDITABLE_STAGES). */
export function proposalEditLock(status: string): string | null {
  if (status === 'draft' || status === 'advice') return null;
  if (status === 'consent' || status === 'test') {
    return `This proposal is in ${proposalPhaseLabel(status)}: members are deciding on this text, so it cannot be edited. To change it, send it back for revision from the proposal page.`;
  }
  return `This proposal is ${proposalPhaseLabel(status).toLowerCase()}: its text is the record of what was decided and cannot be edited.`;
}

function joinWords(words: string[]): string {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0];
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
