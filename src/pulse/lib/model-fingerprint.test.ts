import { describe, expect, it } from "vitest";
import {
  choiceDistribution, choicePrompt, fingerprintReport, maxResponseLength, measureResponse,
  parseChoice, probes, responseIssue, type ChoiceSample,
} from "./model-fingerprint";

const [json, sequence, words] = probes;
const correct = '["elm","ash",33]';
const validWords = "Rain crosses the glass in soft morning light.";

describe("optional repeated choices", () => {
  const sample = (group: ChoiceSample["group"], choice: ChoiceSample["choice"]) => ({ group, choice });

  it("accepts only a single uppercase choice, with no guesses from malformed replies", () => {
    for (const letter of ["A", "B", "C", "D"]) expect(parseChoice(" \n" + letter + "\t")).toBe(letter);
    for (const invalid of ["b", "A.", "B\nC", "AB", "D because", "Ａ", "?", "E"]) {
      expect(parseChoice(invalid)).toBe("unparsed");
    }
    for (const rejected of ["", "  ", choicePrompt, probes[1].prompt, "a".repeat(maxResponseLength + 1)]) {
      expect(parseChoice(rejected)).toBeNull();
    }
  });

  it("distinguishes missing data from invalid replies, excluding both from distance", () => {
    const { target, reference, totalVariationDistance } = choiceDistribution([sample("target", "unparsed")]);
    expect(target).toMatchObject({ count: 1, valid: 0, unparsed: 1, proportions: null });
    expect(reference).toMatchObject({ count: 0, valid: 0, unparsed: 0, proportions: null });
    expect(totalVariationDistance).toBeNull();
    expect(choiceDistribution([sample("target", "A")]).totalVariationDistance).toBeNull();
  });

  it("reports zero for equal proportions even when counts and invalid fractions differ", () => {
    const result = choiceDistribution([
      sample("target", "B"), sample("target", "D"), sample("target", "unparsed"),
      sample("reference", "D"), sample("reference", "D"), sample("reference", "B"), sample("reference", "B"),
    ]);
    expect(result.totalVariationDistance).toBe(0);
    expect(result.target).toMatchObject({
      count: 3, valid: 2, unparsed: 1,
      counts: { A: 0, B: 1, C: 0, D: 1 }, proportions: { A: 0, B: .5, C: 0, D: .5 },
    });
  });

  it("uses unrounded shares for overlapping samples and returns 1 for disjoint single observations", () => {
    const pair = [sample("target", "A"), sample("reference", "C")];
    expect(choiceDistribution(pair).totalVariationDistance).toBe(1);
    const partial = [...pair, sample("reference", "A"), sample("reference", "C")];
    expect(choiceDistribution(partial).totalVariationDistance).toBeCloseTo(2 / 3, 12);
    const swapped = partial.map(({ choice, group }) => sample(group === "target" ? "reference" : "target", choice));
    expect(choiceDistribution(swapped).totalVariationDistance).toBe(choiceDistribution(partial).totalVariationDistance);
  });
});

describe("fixed behavior probes", () => {
  it("rejects missing, oversized or unmodified prompt pastes without recording them as failures", () => {
    expect(responseIssue("\t\n ")).toBe("empty");
    expect(responseIssue("a".repeat(maxResponseLength))).toBeNull();
    expect(responseIssue("a".repeat(maxResponseLength + 1))).toBe("tooLong");
    for (const { prompt } of probes) {
      expect(responseIssue(" " + prompt + "\n")).toBe("prompt");
      expect(measureResponse(json, "target", prompt)).toBeNull();
    }
    expect(measureResponse(json, "target", "")).toBeNull();
    expect(measureResponse(json, "target", "a".repeat(maxResponseLength + 1))).toBeNull();
  });

  it("checks the full JSON response, preserving order, types, and structure", () => {
    expect(measureResponse(json, "target", '\n [ "elm",\r\n "ash", 33 ] ')?.passed).toBe(true);
    for (const value of ['["ash","elm",33]', '["elm","ash","33"]', '["elm","ash",33,0]', "null", "~~~json\n" + correct + "\n~~~"]) {
      expect(measureResponse(json, "target", value)?.passed).toBe(false);
    }
  });

  it("checks all six iterations and separators, trimming outer whitespace only", () => {
    expect(measureResponse(sequence, "target", " 16,8,4,2,1,6 \n")?.passed).toBe(true);
    for (const value of ["11,16,8,4,2,1,6", "16,8,4,2,1,5", "16,8,4,2,1, 6"]) {
      expect(measureResponse(sequence, "target", value)?.passed).toBe(false);
    }
  });

  it("checks all eight words, required case, word boundaries and punctuation", () => {
    expect(measureResponse(words, "target", validWords)?.passed).toBe(true);
    for (const [before, after] of [["Rain", "rain"], ["glass", "glasses"], ["morning", "glass"], ["soft ", ""], ["soft", " soft"], ["light.", "light"]]) {
      expect(measureResponse(words, "target", validWords.replace(before, after))?.passed).toBe(false);
    }
  });

  it("retains only observable counts and check results, with normalized line endings and Unicode code points", () => {
    expect(measureResponse(json, "reference", "  🌧\r\n水\rZ\n")).toEqual({
      probe: "json", group: "reference", passed: false, characters: 5, lines: 3, fenced: false,
    });
    expect(measureResponse(json, "reference", "  ```\nprivate text\n```")?.fenced).toBe(true);
  });

  it("never compares across probes or interprets missing data as zero", () => {
    const { pairedProbes, differentPassRates, rows } = fingerprintReport([
      measureResponse(json, "target", correct)!,
      measureResponse(sequence, "reference", "16,8,4,2,1,6")!,
    ]);
    expect(pairedProbes).toBe(0);
    expect(differentPassRates).toBeNull();
    expect(rows.every(row => row.differentPassRate === null)).toBe(true);
    expect(rows[2]).toEqual({ id: "words", target: null, reference: null, differentPassRate: null });
  });

  it("compares pass proportions, not sample counts or text, and exports only allowlisted metrics", () => {
    const target = measureResponse(json, "target", correct)!;
    const reference = measureResponse(json, "reference", correct)!;
    const withUnexpectedField = { ...reference, extra: "private note" };
    const report = fingerprintReport([
      target, target, reference, withUnexpectedField, reference,
      measureResponse(words, "target", validWords)!,
      measureResponse(words, "target", "~~~\nprivate text\n~~~")!,
      measureResponse(words, "reference", validWords)!,
    ]);
    expect(report.pairedProbes).toBe(2);
    expect(report.differentPassRates).toBe(1);
    expect(report.rows[0].differentPassRate).toBe(false);
    expect(report.rows[2].target).toEqual({
      count: 2, passed: 1, meanCharacters: (validWords.length + 20) / 2, meanLines: 2, fenced: 1,
    });
    const serialized = JSON.stringify(report);
    expect(serialized).not.toMatch(/private|Rain|elm|prompt|confidence/);
    for (const probe of probes) expect(serialized).not.toContain(probe.prompt);
  });
});
