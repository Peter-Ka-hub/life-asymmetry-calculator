import { describe, expect, it } from 'vitest';
import { evaluateDecision } from '../src/engine';
import {
  DECISION_PRESETS,
  createEmptyDecision,
  createPresetDecision,
} from '../src/examples/presets';

describe('Decision presets and empty starter', () => {
  it('createEmptyDecision evaluates cleanly without validation errors and returns independent copies', () => {
    const first = createEmptyDecision();
    const second = createEmptyDecision();

    const evaluated = evaluateDecision(first);
    expect(evaluated.ok).toBe(true);
    expect(first.options).toHaveLength(2);
    expect(first.options[0]?.isBase).toBe(true);
    expect(first.options[0]?.isSelectable).toBe(true);

    first.title = 'Zmieniony tytuł';
    first.options[0]!.name = 'Zmieniona baza';
    first.options[1]!.scenarios[0]!.outcome = 9999;

    expect(second.title).toBe('Nowa decyzja');
    expect(second.options[0]?.name).toBe('Bez zmian');
    expect(second.options[1]?.scenarios[0]?.outcome).toBe(0);
  });

  it('all 3 synthetic presets evaluate cleanly without validation errors and return independent copies', () => {
    expect(DECISION_PRESETS).toHaveLength(3);

    for (const preset of DECISION_PRESETS) {
      const first = createPresetDecision(preset.id);
      const second = preset.create();

      const evaluated = evaluateDecision(first);
      expect(
        evaluated.ok,
        evaluated.ok ? '' : evaluated.errors.map((error) => error.message).join('; '),
      ).toBe(true);

      // Mutating first copy must not affect subsequent copies
      const originalName = second.options[0]!.name;
      const originalOutcome = second.options[0]!.scenarios[0]!.outcome;
      first.options[0]!.name = 'Zmutowana nazwa';
      first.options[0]!.scenarios[0]!.outcome = -12345;

      const third = createPresetDecision(preset.id);
      expect(third.options[0]?.name).toBe(originalName);
      expect(third.options[0]?.scenarios[0]?.outcome).toBe(originalOutcome);
    }

    // Verify expected reference verdicts for T1, T4 and T7 presets
    const t1Eval = evaluateDecision(createPresetDecision('t1-project'));
    expect(t1Eval.ok && t1Eval.verdict.type).toBe('leadsInEv');
    expect(t1Eval.ok && t1Eval.verdict.leaderOptionIds).toEqual(['B']);

    const t4Eval = evaluateDecision(createPresetDecision('t4-ticket'));
    expect(t4Eval.ok && t4Eval.verdict.type).toBe('tieInEv');

    const t7Eval = evaluateDecision(createPresetDecision('t7-safety'));
    expect(t7Eval.ok && t7Eval.verdict.type).toBe('singleOrNoFeasible');
    expect(t7Eval.ok && t7Eval.feasibleConfirmedIds).toEqual(['C']);
  });
});
