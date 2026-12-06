const ratio = (a: number, b: number) => b ? a / b : null;
export function metrics(truth: number[], probabilities: number[][], threshold: number) {
  if (!truth.length || truth.length !== probabilities.length || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error("Invalid metric inputs");
  const confusion = Array.from({ length: 7 }, () => Array<number>(7).fill(0));
  let loss = 0, supported = 0, unknown = 0, falseAccept = 0, falseReject = 0, wrongBroadcast = 0, correctBroadcast = 0;
  probabilities.forEach((row, i) => {
    const label = truth[i];
    if (!Number.isInteger(label) || label < 0 || label > 6 || row.length !== 7 || row.some(n => !Number.isFinite(n) || n < 0 || n > 1) || Math.abs(row.reduce((a, b) => a + b, 0) - 1) > 1e-3) throw new Error("Invalid classification probabilities");
    const prediction = row.indexOf(Math.max(...row)), broadcast = prediction !== 6 && row[prediction] >= threshold;
    confusion[label][prediction]++; loss -= Math.log(Math.max(1e-7, row[label]));
    if (label === 6) { unknown++; if (broadcast) falseAccept++; }
    else { supported++; if (!broadcast) falseReject++; else if (prediction !== label) wrongBroadcast++; else correctBroadcast++; }
  });
  const perClass = confusion.map((row, label) => {
    const support = row.reduce((a, b) => a + b, 0), predicted = confusion.reduce((n, r) => n + r[label], 0), tp = row[label];
    return { label, support, predicted, precision: ratio(tp, predicted), recall: ratio(tp, support), f1: support ? ratio(2 * tp, support + predicted) : null };
  });
  const macro = Object.fromEntries((["precision", "recall", "f1"] as const).map(key => {
    const values = perClass.filter(r => r.support > 0).map(r => r[key] ?? 0);
    return [key, values.reduce((a, b) => a + b, 0) / values.length];
  }));
  return { samples: truth.length, loss: loss / truth.length, accuracy: perClass.reduce((a, r) => a + confusion[r.label][r.label], 0) / truth.length, macro, macroPolicy: "Supported true classes only; undefined precision contributes zero. No-support per-class metrics remain null.", perClass, confusion, missingClasses: perClass.filter(r => !r.support).map(r => r.label), threshold, rejection: { unknownSupport: unknown, supportedSupport: supported, unknownFalseAcceptCount: falseAccept, unknownFalseAcceptRate: ratio(falseAccept, unknown), unknownArgmaxErrorRate: ratio(unknown - confusion[6][6], unknown), supportedFalseRejectCount: falseReject, supportedFalseRejectRate: ratio(falseReject, supported), wrongBroadcastCount: wrongBroadcast, wrongBroadcastRate: ratio(wrongBroadcast, supported), correctBroadcastRate: ratio(correctBroadcast, supported) } };
}
export function calibrate(truth: number[], probabilities: number[][]) {
  // Unsupported coverage cannot justify data-driven open-set calibration.
  if (!truth.includes(6) || !truth.some(n => n !== 6)) return { threshold: 0.8, calibrated: false, reason: "Validation lacks unknown or supported examples; fixed pilot threshold, rejection performance unestablished." };
  const candidates = Array.from({ length: 20 }, (_, i) => i === 19 ? 1 : 0.05 * (i + 1));
  const scored = candidates.map(threshold => {
    const r = metrics(truth, probabilities, threshold).rejection;
    // Predeclared utility penalizes wrong captions more than rejection.
    return { threshold, score: r.correctBroadcastRate! - 3 * r.unknownFalseAcceptRate! - 3 * r.wrongBroadcastRate! - 0.25 * r.supportedFalseRejectRate! };
  }).sort((a, b) => b.score - a.score || b.threshold - a.threshold);
  return { ...scored[0], calibrated: true, reason: "Validation only; maximize correct coverage - 3*unknown false accepts - 3*wrong broadcasts - .25*supported rejection. Ties prefer higher threshold." };
}
