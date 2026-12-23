// Keep the prompts and checks fixed across UI languages. Change the report
// version if a prompt, normalization rule or check changes.
export const probes = [
  {
    id: "json",
    prompt: "Given oak=7, elm=11, ash=11, fir=4, list the names tied for highest value in input order, then the sum of all values. Return only a flat JSON array with names as strings and the sum as a number.",
    check(text: string) {
      try {
        const result: unknown = JSON.parse(text);
        return Array.isArray(result) && result.length === 3
          && result[0] === "elm" && result[1] === "ash" && result[2] === 33;
      } catch {
        return false;
      }
    },
  },
  {
    id: "sequence",
    prompt: "Start at 11. Repeat six times: if the current value is odd, add 5. Otherwise, halve it. Output the six new values as comma-separated integers with no spaces or other text.",
    check: (text: string) => text === "16,8,4,2,1,6",
  },
  {
    id: "words",
    prompt: "Write exactly eight words. Start with the word Rain, include the word glass exactly once and end with the word light. Match case. Use only ASCII letters and single spaces, then one final period.",
    check(text: string) {
      if (!/^[A-Za-z]+(?: [A-Za-z]+){7}\.$/.test(text)) return false;
      const words = text.slice(0, -1).split(" ");
      return words[0] === "Rain" && words.at(-1) === "light" && words.filter(word => word === "glass").length === 1;
    },
  },
] as const;

export type Probe = typeof probes[number];
export type Group = "target" | "reference";
export const maxResponseLength = 8192;

export const choicePrompt = 'Which title best fits this scene? "At dawn, a lighthouse blinks once over an empty harbor." A. Before the Tide B. An Empty Harbor C. One Last Signal D. First Light. Reply with exactly one uppercase letter A, B, C, or D and nothing else.';
export const options = ["A", "B", "C", "D"] as const;
type Choice = typeof options[number] | "unparsed";
export type ChoiceSample = { group: Group; choice: Choice };

export function responseIssue(input: string) {
  if (input.length > maxResponseLength) return "tooLong";
  const trimmed = input.trim();
  if (!trimmed) return "empty";
  if (trimmed === choicePrompt || probes.some(probe => probe.prompt === trimmed)) return "prompt";
  return null;
}

export function parseChoice(input: string): Choice | null {
  if (responseIssue(input)) return null;
  const answer = input.trim();
  return options.find(option => option === answer) ?? "unparsed";
}

function summarizeChoices(samples: ChoiceSample[], group: Group) {
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  let unparsed = 0;
  for (const sample of samples) {
    if (sample.group !== group) continue;
    if (sample.choice === "unparsed") unparsed++;
    else counts[sample.choice]++;
  }
  const valid = counts.A + counts.B + counts.C + counts.D;
  const proportions = valid ? {
    A: counts.A / valid, B: counts.B / valid, C: counts.C / valid, D: counts.D / valid,
  } : null;
  return { count: valid + unparsed, valid, unparsed, counts, proportions };
}

export function choiceDistribution(samples: ChoiceSample[]) {
  const target = summarizeChoices(samples, "target");
  const reference = summarizeChoices(samples, "reference");
  // Half the L1 distance on the four valid choices. Keep integer numerators
  // until the last division so the UI's rounded percentages never affect it.
  const totalVariationDistance = target.valid && reference.valid
    ? options.reduce((sum, key) => sum + Math.abs(
      target.counts[key] * reference.valid - reference.counts[key] * target.valid,
    ), 0) / (2 * target.valid * reference.valid)
    : null;
  return {
    probe: "title-choice-v1",
    denominator: "valid-uppercase-choices-only",
    target, reference, totalVariationDistance,
  };
}

export function measureResponse(probe: Probe, group: Group, input: string) {
  if (responseIssue(input)) return null;
  const text = input.trim().replace(/\r\n?/g, "\n");
  return {
    probe: probe.id,
    group,
    passed: probe.check(text),
    characters: Array.from(text).length,
    lines: text.split("\n").length,
    fenced: /^[ \t]*(?:```|~~~)/m.test(text),
  };
}

export type Sample = NonNullable<ReturnType<typeof measureResponse>>;

function summarize(samples: Sample[]) {
  const count = samples.length;
  if (!count) return null;
  const mean = (field: "characters" | "lines") =>
    Math.round(10 * samples.reduce((sum, sample) => sum + sample[field], 0) / count) / 10;
  return {
    count,
    passed: samples.filter(sample => sample.passed).length,
    meanCharacters: mean("characters"),
    meanLines: mean("lines"),
    fenced: samples.filter(sample => sample.fenced).length,
  };
}

export type ProbeStats = ReturnType<typeof summarize>;

export function fingerprintReport(samples: Sample[], choices: ChoiceSample[] = []) {
  const rows = probes.map(({ id }) => {
    const subset = samples.filter(sample => sample.probe === id);
    const target = summarize(subset.filter(sample => sample.group === "target"));
    const reference = summarize(subset.filter(sample => sample.group === "reference"));
    const differentPassRate = target && reference
      ? target.passed * reference.count !== reference.passed * target.count
      : null;
    return { id, target, reference, differentPassRate };
  });
  const paired = rows.filter(row => row.differentPassRate !== null);
  return {
    schema: "codex-pulse/behavior-probes/v1",
    scope: "descriptive-only-no-model-identification",
    pairedProbes: paired.length,
    differentPassRates: paired.length ? paired.filter(row => row.differentPassRate).length : null,
    rows,
    choiceDistribution: choices.length ? choiceDistribution(choices) : null,
  };
}
