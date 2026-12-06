# GRU V3 phrase training collection

Use the existing route: **http://localhost:3000/research/data-collection** (`npm run dev` from the frontend directory). No second collection route was created. The existing authentication wrapper is unchanged.

## Modes and compatibility

The **Collection mode** selector defaults to **Existing Research Collection**. Its vocabulary, reviewed-label requirements, four-second recorder, timestamp-based research preprocessing, bundle kind `bdsl-temporal-landmarks`, validators and CLI contract are unchanged.

Choose **Phrase Training Collection** for a separate versioned contract. Mode switching is blocked while the camera is running, a take/import is pending, or accepted samples remain in memory. Save and remove queued samples before switching. Switching modes resets that mode's temporary settings/progress receipts; files already saved on disk remain intact.

The phrase mode imports the dedicated [phrase vocabulary](dataset/manifests/phrase-v3-vocabulary.json). Existing manifests are not overwritten.

| Class | ID | Bangla | Category |
| --- | --- | --- | --- |
| 0 | hello | হ্যালো | Phrase |
| 1 | good_morning | শুভ সকাল | Phrase |
| 2 | good_night | শুভরাত্রি | Phrase |
| 3 | how_are_you | আপনি কেমন আছেন? | Phrase |
| 4 | i_am_fine | আমি ভালো আছি | Phrase |
| 5 | good_afternoon | শুভ অপরাহ্ণ | Phrase |
| 6 | unknown | অচেনা বা অসমর্থিত ইশারা | Negative gesture |

Definitions remain **provisional**, with no expert-review claim. Pilot acknowledgement enables deliberate pilot collection but never changes that status. Establish consistent references and signing variants with qualified BdSL signers before a validated collection study; any later reviewed vocabulary needs a separate versioned contract.

`unknown` has variable hand usage and no forced static/dynamic phrase definition. Collect deliberate unsupported movements, stationary hands and incomplete phrases under that manually selected label. Empty/no-hand background recordings are rejected. No model predicts labels, trains on captures, or automatically accepts samples.

## Collect real recordings

1. Select Phrase Training Collection. Enter a pseudonymous participant ID such as `P001` and session ID such as `S001`. Use the **same participant ID for the same person across every session**. Changing the participant clears current consent.
2. Confirm participant consent and acknowledge the provisional pilot definitions. These are local assertions, not expert or ethics-board approval. Keep identities and consent records separately.
3. Explicitly select the intended phrase or negative category. Set duration to **4, 6 or 8 seconds**, countdown to **0–10 seconds**, and the per-class target (default **20**, total 140 recordings).
4. Start camera. The shared research/inference tracker uses unmirrored front-camera pixels, ideal 640×480, two hands, complexity 1, detection/tracking thresholds 0.7 and target 15 FPS. Video and green overlay are mirrored together. Raw versus accepted hand counts, processed FPS and reported handedness scores are shown.
5. Record sample, sign during the capture interval, and optionally choose Stop take and review. Manual takes must last at least two seconds; the selected duration remains the maximum. A countdown can be cancelled without creating a take.
6. Review the selected label, frame counts, valid coverage, FPS, capture gaps and structural quality. Click **Accept sample** (or Accept with warnings) only after verifying the intended sign. Capturing/reviewing alone adds nothing to the queue.
7. Discard incorrect takes, use **Discard and re-record** to begin another countdown immediately, or delete an accepted local sample and explicitly record a replacement. Deleting does not edit previously downloaded files.
8. Use different real takes, participants, speeds, lighting and sessions. Do not collect near-identical frames or count repeated copies as new data. Capture quality checks cannot establish sign correctness or recognition accuracy.

Stopping the camera cancels unfinished capture but preserves an existing review. No webcam audio/video file is retained. Data is memory-only; refresh/navigation loses unsaved captures and progress.

## Export, capacity and import

The local queue is bounded at **100 samples / 20 MiB**. Exports are split into individually downloadable **5 MiB** parts, each with a complete contract and mappings. A pending review survives capacity errors. At capacity, export the accepted queue, verify the files, confirm they were saved, and click **Remove downloaded samples from queue**. Only downloaded samples are removed, and only after that confirmation. Other samples and the pending take stay intact.

Per-class progress includes queued samples and confirmed saved-batch receipts while phrase mode remains open. Receipts retain only IDs, class indices and motion fingerprints, allowing duplicate screening after raw saved batches are removed. They do not persist across reloads or leaving the mode. The 20-per-class target is a progress guide, not an automatic labeler, acceptance rule or sufficient dataset size for generalization.

Import phrase JSON one batch at a time with the camera stopped and no pending take. The entire proposed merge is validated before the explicit **Accept validated import** button is shown. A failed import leaves the existing queue intact. Both duplicate IDs and exact normalized motion sequences are rejected, including across class labels and saved batches in the current visit. Motion screening uses a stable FNV pair, not cryptographic identity or fuzzy near-duplicate detection. Repeated normalized sequences across genuinely different recordings can also be flagged for human review.

Imported data must match the fixed class mappings, detector settings, consent/acceptance chronology, raw hand slots, quality and features. The validator reruns the shared preprocessor on imported raw frames and requires exact numeric feature parity. No accepted samples are silently relabeled or partially imported. Existing research JSON and phrase JSON are intentionally not interchangeable; each mode rejects the other contract.

## One shared preprocessing implementation

`PhraseCamera` reads raw MediaPipe results through `HandTrackingSession`. It calls the existing **`phraseFrame()`**, before any research collision filtering. The phrase recorder stores unnormalized xyz coordinates in the resulting physical-left/right slots with offsets from recording start. These raw slot frames are retained in exports for auditing; they do not include discarded low-confidence observations, camera images or world landmarks.

The existing **`preprocessPhrase()`** is called directly for review, acceptance validation and import validation. No parallel normalization/resampling algorithm was added. It uses:

- Unmirrored input; reported Right → physical-left slot, reported Left → physical-right slot.
- Handedness confidence ≥0.8, keeping the highest-confidence finite observation per slot.
- The first valid frame's present wrists as a shared fixed origin, and maximum absolute displacement across the whole take as a shared scale.
- 32 evenly spaced frame indices, floor/ceil interpolation, both bounding observations required for a hand, and a maximum measured adjacent-frame gap of 250 ms.
- 63 left xyz coordinates, 63 right xyz coordinates, then left/right binary presence masks. Missing-hand coordinates remain zero.
- Float32 assignment, followed by `Array.from(row)` before JSON serialization. No typed-array objects are serialized as numeric-key maps.
- At least eight valid capture frames, ≥60% hand coverage, and at least eight usable resampled rows. The phrase collection contract additionally requires 2–8 seconds and effective FPS ≥1, with low-FPS/gap warnings.

The research mode still uses its original collision rejection and timestamp-based transformer. Its behavior is not silently substituted into phrase training. Any future feature math or handedness change needs a new preprocessing version and coordinated inference/training change.

## Exact JSON contract

The complete structural JSON Schema is [phrase-training.schema.v1.json](dataset/manifests/phrase-training.schema.v1.json). Runtime validation additionally enforces float32 values, masks versus zeroed coordinates, raw-feature parity, recomputed quality, consistent labels, time relationships, duplicates and byte bounds.

The exported top-level object is exactly:

```json
{
  "schemaVersion": 1,
  "kind": "bdsl-phrase-training",
  "preprocessingVersion": "phrase-frame-index-v1",
  "inputShape": [32, 128],
  "vocabularyVersion": "bdsl-phrase-v3-pilot-v1",
  "vocabularyReviewStatus": "provisional",
  "labels": {
    "0": "হ্যালো",
    "1": "শুভ সকাল",
    "2": "শুভরাত্রি",
    "3": "আপনি কেমন আছেন?",
    "4": "আমি ভালো আছি",
    "5": "শুভ অপরাহ্ণ",
    "6": "অচেনা বা অসমর্থিত ইশারা"
  },
  "labelIds": {
    "0": "hello",
    "1": "good_morning",
    "2": "good_night",
    "3": "how_are_you",
    "4": "i_am_fine",
    "5": "good_afternoon",
    "6": "unknown"
  },
  "samples": []
}
```

Every sample has exactly these required fields (no hidden prediction or account data):

| Field | Type / meaning |
| --- | --- |
| `id` | UUID v4 |
| `participantId`, `sessionId` | `P` + 3–6 digits, `S` + 3–8 digits |
| `label`, `labelId` | Integer 0–6 and matching fixed machine ID |
| `capturedAt`, `acceptedAt` | UTC ISO timestamps; explicit acceptance must be after capture completion |
| `durationMs` | Actual bounded duration, number 2000–8000 |
| `requestedDurationMs` | 4000, 6000 or 8000 |
| `countdownMs` | Integer 0–10000 |
| `stoppedBy` | `manual` or `duration`; automatic stop matches requested duration |
| `preprocessingVersion` | `phrase-frame-index-v1` |
| `vocabularyVersion` | `bdsl-phrase-v3-pilot-v1` |
| `detector` | `{name:"@mediapipe/hands", version:"0.4.1675469240", selfieMode:false, maxNumHands:2, modelComplexity:1, minDetectionConfidence:0.7, minTrackingConfidence:0.7, handednessConfidence:0.8, targetFps:15}` |
| `orientation` | `{inputMirrored:false, previewMirrored:true, handedness:"swap-unmirrored", width:<integer>, height:<integer>}` |
| `consent` | `{confirmed:true, protocolVersion:"phrase-pilot-consent-v1", confirmedAt:<UTC ISO timestamp before capture>}` |
| `labelReview` | `{status:"provisional", pilotAcknowledged:true}` |
| `quality` | `{status:"accepted" or "warning", frameCount, validFrames, missingRatio, effectiveFps, maxGapMs, reasons:string[]}`; recomputed from raw capture |
| `values` | Ordinary numeric arrays `[32][128]`, float32-representable, finite, binary last-two masks |
| `frames` | Raw slot frames `{timestamp:<offset ms>, hands:[left,right]}`; a hand is `null` or exactly 21 `{x,y,z}` points; strictly increasing offsets within duration |

JSON canonicalizes negative zero to zero; they are numerically equivalent here. Raw slots preserve geometry before normalization but are not full video or a complete copy of every rejected MediaPipe observation.

## Google Colab loading example — no extraction or training

Upload all saved phrase batches in one Colab upload operation. This code reads already processed features; **it does not invoke Python MediaPipe, normalize again or train a model**.

```python
from google.colab import files
import json
import hashlib
import numpy as np

uploaded = files.upload()
version = "phrase-frame-index-v1"
ids = ["hello", "good_morning", "good_night", "how_are_you",
       "i_am_fine", "good_afternoon", "unknown"]
bangla = ["হ্যালো", "শুভ সকাল", "শুভরাত্রি", "আপনি কেমন আছেন?",
          "আমি ভালো আছি", "শুভ অপরাহ্ণ", "অচেনা বা অসমর্থিত ইশারা"]
expected_labels = {str(i): name for i, name in enumerate(bangla)}
expected_ids = {str(i): name for i, name in enumerate(ids)}
records, xs, ys = [], [], []
seen_ids, seen_motion = set(), set()

for filename, data in uploaded.items():
    bundle = json.loads(data.decode("utf-8"))
    assert bundle["schemaVersion"] == 1
    assert bundle["kind"] == "bdsl-phrase-training"
    assert bundle["preprocessingVersion"] == version
    assert bundle["inputShape"] == [32, 128]
    assert bundle["vocabularyVersion"] == "bdsl-phrase-v3-pilot-v1"
    assert bundle["vocabularyReviewStatus"] == "provisional"
    assert bundle["labels"] == expected_labels
    assert bundle["labelIds"] == expected_ids
    for sample in bundle["samples"]:
        label = sample["label"]
        assert type(label) is int and 0 <= label < 7
        assert sample["labelId"] == ids[label]
        assert sample["preprocessingVersion"] == version
        assert sample["quality"]["status"] in ("accepted", "warning")
        assert sample["consent"]["confirmed"] is True
        assert sample["labelReview"] == {
            "status": "provisional", "pilotAcknowledged": True}
        values = np.asarray(sample["values"], dtype=np.float32)
        assert values.shape == (32, 128) and np.isfinite(values).all()
        masks = values[:, 126:]
        assert np.isin(masks, [0, 1]).all()
        assert np.count_nonzero(masks.any(axis=1)) >= 8
        coordinates = values[:, :126].reshape(32, 2, 63)
        assert (coordinates[masks == 0] == 0).all()
        fingerprint = hashlib.sha256(values.astype("<f4").tobytes()).hexdigest()
        assert sample["id"] not in seen_ids, "Duplicate sample ID across batches"
        assert fingerprint not in seen_motion, "Duplicate normalized motion across batches"
        seen_ids.add(sample["id"])
        seen_motion.add(fingerprint)
        records.append(sample)
        xs.append(values)
        ys.append(label)

assert records, "Upload at least one accepted real recording"
X = np.stack(xs).astype(np.float32)           # [N, 32, 128]
y = np.asarray(ys, dtype=np.int64)            # [N]
participant_groups = np.asarray([s["participantId"] for s in records])
session_groups = np.asarray([s["sessionId"] for s in records])
labels = expected_labels
print(X.shape, y.shape)
print("Per-class counts:", np.bincount(y, minlength=7))
```

The TypeScript importer remains the full raw/features audit validator; this short Colab example performs loading/shape/mask/duplicate checks without reimplementing preprocessing. Keep participant IDs for signer-disjoint evaluation; do not randomly split near-identical takes or mix the same source recording across training and test. With only one signer, independent signer accuracy cannot be measured. More than 20 diverse recordings per class may be needed, and negative gestures cannot cover every unknown sign.

## Files in this implementation

Created:

- `dataset/manifests/phrase-v3-vocabulary.json`
- `dataset/manifests/phrase-training.schema.v1.json`
- `src/@modules/research/phrase-training/vocabulary.ts`
- `src/@modules/research/phrase-training/dataset.ts`
- `src/@modules/research/phrase-training/recorder.ts`
- `src/@modules/research/components/CollectionPreview.tsx`
- `src/@modules/research/components/PhraseTrainingCollection.tsx`
- `tests/helpers/phrase-training-fixture.mjs`
- `tests/phrase-training.test.mjs`
- `e2e/phrase-collection.spec.ts`
- `PHRASE-TRAINING-V3.md`

Modified:

- `src/@modules/research/components/DataCollection.tsx`: same-route mode ownership and shared preview; old research mode stays the default.
- `src/@modules/research/recorder.ts`: exports its existing platform clock/type for reuse; research duration/state behavior unchanged.
- `src/@modules/phrase-recognition/preprocess.ts`: exports the shared preprocessing version constant; no feature-math changes.
- `playwright.phrase.config.ts`: adds collection UI tests and opt-in synthetic-camera launch arguments.

The route's page/auth wrapper, research schema/validators/vocabulary/CLI, meeting code, backend, alphabet model, GRU weights and five-class phrase-demo mapping were not edited for this task. No training was run. The reported V2 100% training versus 16.67% held-out result motivates collection; it is not a new evaluation result from this implementation.

## Verification results — November 26, 2026

- `node --experimental-strip-types --test tests/phrase*.test.mjs tests/research-lifecycle.test.mjs tests/research-data.test.mjs`: PASS, all five files. The new phrase-training file contains 10 individual tests. Coverage includes the independent Python feature fixture, raw-handedness selection before research collision filtering, 4/6/8-second capture, configurable countdown, manual stop, explicit acceptance/discard, stationary-hand negatives, no-hand rejection, strict JSON import/export, mask/shape/nonfinite rejection, raw/features parity, duplicates across batches, capacity handling, JSON Schema field parity and unchanged research bundle roundtrip. Existing camera cleanup and repeated actual model inference tests pass.
- `node scripts/verify-phrase-model.mjs`: PASS, all five original reference samples; maximum probability difference `5.960464477539063e-8`.
- `npm run test:temporal`: PASS.
- `npm run typecheck`: PASS.
- Targeted ESLint covering every created/modified TypeScript/JavaScript file for this task: PASS.
- `npm run build`: PASS. Both original collection and phrase-demo routes remain; no additional collection route appears. Next.js needed its usual local CSS-worker ports outside the execution sandbox.
- `COLLECTION_CAMERA=1 npx playwright test --config playwright.phrase.config.ts`: PASS, 4 tests; 1 optional real-signer video test skipped because `PHRASE_VIDEO` was not enabled. Collection checks run the production UI with only authentication responses mocked (no backend accounts created). They verify mode switching/settings, explicit import acceptance, real JSON downloads, saved-batch counts/duplicate detection, no dataset POSTs/model loads in collection, and actual browser MediaPipe with a synthetic no-hand camera. The actual-detector test rejects background-only capture, re-records/cancels, and checks that all camera tracks end on stop. The original phrase-demo model loading/privacy smoke also passes. This does not measure physical-webcam sign quality or recognition accuracy.
- `node --experimental-strip-types --test tests/research-cli.test.mjs`: FAIL, the pre-existing `Unexpected end of JSON input` at line 17 caused by empty CLI stdout. This same failure predates this task; `scripts/dataset.mts` was not changed. Old bundle schema/validation compatibility is covered by the passing unit tests, but the CLI's existing test failure remains unresolved.

The browser checks initially exposed missing explicit accessible labels on two selectors; those labels were fixed, the app rebuilt, and all enabled checks rerun successfully. A local screenshot is available at `/tmp/phrase-v3-collection.png`.

The Colab snippet was supplied as an example, not executed against a Colab session in this task. NumPy is not installed in the local Python environment; no new dependency was installed. Python syntax was checked locally. Synthetic test coordinates are test-only data and must never be mixed into the real training dataset.

## Remaining limits

All queues, saved-batch receipts, settings and targets are in-memory; downloaded files are the durable copies. A browser cannot verify that a download was physically saved, hence the explicit confirmation before removal. Byte/count caps still require exporting and removing batches during a 140-sample collection run. Near-duplicate and semantic-label errors require human review. No new background/no-hand contract, expert-reviewed sign references, V3 model training or seven-class inference deployment was implemented. New samples still need consent, diverse real signers/sessions, careful labels and independent held-out evaluation.

## Phase 2 audit — November 28, 2026

Run from the frontend directory:

```sh
npm run phrase:audit
node --experimental-strip-types --test tests/phrase-audit.test.mjs tests/phrase-training.test.mjs tests/phrase.test.mjs
npm run typecheck
npx eslint scripts/phrase-audit.mts tests/phrase-audit.test.mjs
```

The audit recursively reads `dataset/phrase-training`, reuses the production phrase bundle/sample validators, and writes **metadata only** to private, Git-ignored `dataset/reports/phrase-v3-audit.json`. Exit code 2 means blocked, not an unexpected crash. Source bundles are never rewritten. The report records every discovered filename and SHA-256, per-file results, every conflicting occurrence with UUID and source index, distributions, quality metrics, exact-feature duplicates and exclusions. A source-manifest hash makes subsequent changes detectable. No tensor dataset or split is frozen by this command. Raw exports are now explicitly Git-ignored.

### Findings

| File under dataset/phrase-training | Entries | Declared participant/session |
| --- | ---: | --- |
| bdsl-phrase-training-1795681409667-part-1.json | 21 | P002/S001 |
| bdsl-phrase-training-1795681409667-yesin-part-1.json | 21 | P001/S001 |
| bdsl-phrase-training-1795694360736-part-2.json | 10 | P002/S001 |
| bdsl-phrase-training-1795851560681-fahim-part-1.json | 32 | P003/S003 |
| bdsl-phrase-training-1795851561621-fahim-part-2.json | 16 | P003/S003 |
| bdsl-phrase-training-Yeasin-part-2-P001-S002.json | 30 | P001/S002 |

All 130 entries individually pass the existing validator: schema 1, `phrase-frame-index-v1`, `bdsl-phrase-v3-pilot-v1`, seven-class label ordering, detector settings, consent/chronology, raw landmarks, exact float32 `values[32][128]`, masks, recomputed features and recomputed quality. The feature field is **values**, not `processedValues`. All 130 quality statuses are accepted; no quality warnings, corrupt samples, incompatible bundles or synthetic source-path markers were found. This does not prove semantic label accuracy or physical consent authenticity.

There are 109 distinct UUIDs and 109 distinct feature sequences. The first two files contain the same 21 UUIDs/features but disagree on participant identity (P002 versus P001). Their labels agree. Neither filename is evidence sufficient to resolve identity. All 42 conflicting occurrences are quarantined; 88 recordings remain unambiguous candidates. No training dataset is frozen and no trainer is started. The full report lists all 21 conflict groups rather than silently retaining whichever file sorts first.

| Class ID / label | Original entries (duplicates included) | Unique sequences, signer unresolved | Unambiguous candidates |
| --- | ---: | ---: | ---: |
| 0 hello | 29 | 26 | 23 |
| 1 good_morning | 17 | 14 | 11 |
| 2 good_night | 17 | 14 | 11 |
| 3 how_are_you | 22 | 19 | 16 |
| 4 i_am_fine | 22 | 19 | 16 |
| 5 good_afternoon | 17 | 14 | 11 |
| 6 unknown | 6 | 3 | 0 |
| Total | 130 | 109 | 88 |

Original declared participant totals are P001=51, P002=31, P003=48; these are not trustworthy independent-signer sample counts until the conflicting copies are resolved. Session totals are P001/S001=21, P001/S002=30, P002/S001=31, P003/S003=48. Session IDs are scoped to the participant, so repeated S001 alone is not a conflict. Unambiguous totals are P001/S002=30, P002/S001=10 and P003/S003=48. P002's unambiguous recordings cover only classes 3 and 4. P003 has 18 hello recordings and six each of classes 1–5, with no unknown.

Capture FPS ranges 14.004–15.080 (entry-weighted mean 14.770). Missing-hand frame fraction ranges 0–21.667%; maximum capture gaps range 66.9–135.9 ms. These are capture-quality measurements, not recognition accuracy. The unique hello-to-unknown imbalance is 26:3. Only three unique unknown recordings exist and all share the unresolved signer identity.

### Conditional evaluation and training plan

Identity confirmation is required before choosing or exporting any splits. Do not delete or edit originals to resolve the issue; a future explicit resolution manifest should cite source hashes and UUIDs and record the confirmed signer. Re-audit after applying the approved resolution in preparation tooling. Exact hashing does not rule out near duplicates; inspect unusually similar sequences and preserve source/group provenance for all later augmentations.

With only three signers, participant-held-out evaluation is more informative than a random recording split. Predeclare folds and hyperparameters; use only the training-side signers for validation and calibration. Report each held-out signer separately and aggregate out-of-fold predictions without selecting the best test fold. Repeated architecture selection based on those held-out results would contaminate their interpretation as final tests. A single locked signer test with validation grouped within the remaining recordings is an alternative when class/session coverage permits; any same-signer validation limitation must be disclosed.

**A fully covered seven-class signer-disjoint train/validation/test experiment is impossible with current unknown coverage.** When its only signer is held out, training has no unknown examples; when that signer is retained for training, held-out other signers have no unknown examples. Do not synthesize unknown test data, move recordings across signer boundaries or report an unavailable unknown false-accept rate as zero. Unknown rejection can only receive a limited, explicitly same-signer pilot assessment if a defensible separate calibration/evaluation partition exists. Three takes provide very weak evidence, and unknown never guarantees rejection of all unsupported gestures. No additional collection is assumed for this phase.

After identity resolution and audit approval, prepare a dedicated phrase trainer using unchanged validated `values`, preserving left/right slots and masks. Reuse the existing TFJS recurrent builders/export utilities where compatible, without invoking research timestamp preprocessing. Proposed predeclared candidates: small GRU and LSTM (16 or 32 units, dense 16, dropout 0.2), plus a compact flattened-sequence linear softmax baseline. Initial conservative settings: seed 42, Adam 0.001, batch size 8, maximum 60 epochs, validation-loss early stopping with patience 8 and restoration of best weights. These settings are recommendations, not tuned results.

Derive inverse-frequency class weights from training records only, capped to avoid unstable influence from three unknown takes. Do not pretend weights replace missing signer diversity. Begin without augmentation; an optional predeclared ablation may use slight temporal warps of training sequences, preserving masks and hand ordering, with every augmented child retaining its parent's split. Avoid horizontal flips, hand swaps or unreviewed spatial transformations. Record augmented and original counts separately. If validation lacks a class, disclose that calibration/model selection cannot assess it; fail rather than training a purported seven-class fold with an absent training class.

Report seven-class accuracy, macro precision/recall/F1, per-class support and confusion matrix; identify undefined/no-support metrics rather than fabricating values. Separately report unknown misclassification and **broadcast** false accepts, supported-phrase rejection and wrong accepted phrases, with explicit denominators. Tune any confidence threshold only on validation, using a predeclared error/coverage objective. Never pick a threshold using held-out test predictions.

Versioned exports should remain private until deployment approval and include model/weights, fixed seven-label order, preprocessing contract, seeds, split/source hashes, configuration, validation-only calibration, metrics and TFJS version. Verify export reload probability parity and browser preprocessing/prediction parity on private fixtures. Preserve `public/model` and `public/phrase-model`; no meeting or authentication changes are part of this phase.

**Training command status:** the follow-up below implements the dedicated trainer and guarded preparation tools. The actual dataset remains blocked by signer attribution; no splits have been frozen and no final model has been trained. The old `phrase-pilot/train.mts` and research temporal CLI are not substitutes for this phrase-specific trainer.

### Actual verification for this audit

- `npm run phrase:audit`: completed all six files; intentional exit 2 with `status: blocked` for the 21 signer conflicts. Repeated run reproduced the counts and source manifest.
- Audit, phrase-training and phrase preprocessing test files: PASS (three files). New audit cases cover recursive discovery, source preservation, signer conflict quarantine, exact duplicate handling, invalid-sample diagnostics, incompatible envelopes, label/session conflicts, empty inputs and explicit synthetic paths.
- `npm run typecheck`: PASS.
- Targeted ESLint for the audit command and tests: PASS after using the repository's permitted `console.info` method.
- `node scripts/verify-phrase-model.mjs`: PASS on all five existing reference samples, maximum probability difference `5.960464477539063e-8`. This is existing-model numerical parity, not new-model accuracy.
- All six source hashes rechecked against the report: unchanged. The 21 paired conflicting records differ only in `participantId`.
- `git diff --check`: PASS. Raw source files and private audit report are Git-ignored; no participant tensors or datasets were added to public assets.

Changed source files in this phase: `.gitignore`, `package.json`, this document; added `scripts/phrase-audit.mts` and `tests/phrase-audit.test.mjs`. Generated private metadata report: `dataset/reports/phrase-v3-audit.json`. No build/browser/meeting tests or model training were run for this audit-only change. Meeting, server, authentication, static model, five-class model and phrase preprocessing sources remain unchanged.

## Phase 2 follow-up: executable training preparation

Following the request to finish the task, `research/phrase/` now contains a dedicated phrase-only pipeline. It imports the existing validated features and reuses TFJS, the research seeded PRNG and model save/load utilities. It does **not** use research timestamp preprocessing or modify any deployed inference engine. The previous observation called the features `processedValues`; inspection confirms the actual JSON field is `values`.

Files added: `research/phrase/{package.json,data.ts,metrics.ts,train.ts,browser.ts,cli.mts}` and `tests/phrase-pipeline.test.mjs`. Package scripts now expose `phrase:train` and `test:phrase-pipeline`.

### Implemented safeguards and training behavior

- Recursive audit and source-hash-bound resolution manifest. An explicit `confirmedBy` and a selected original file per conflicting UUID are required. Only the chosen source is retained, without rewriting either original. Label, session or feature conflicts cannot be overridden by this signer-only resolution mechanism.
- Exact duplicate removal by UUID, normalized features and raw frames. Original provenance follows each retained recording. Synthetic-marked files and invalid/incompatible samples block preparation for review; nothing silently enters training.
- Explicit split selectors, either by participant or participant/session. Every retained recording belongs to exactly one split. Test participants must always be disjoint from both training and validation. Training/validation share a participant only under the explicitly declared session-based validation policy, with separate sessions. All seven classes must occur in training. Missing validation/test classes are disclosed.
- Separate GRU and LSTM candidates, default 16 recurrent units, dense 16 and dropout 0.2, plus a lightweight temporal-mean linear softmax baseline. Fixed seven-label output. Seed 42; Adam 0.001; batch 8; maximum 60 epochs; early stopping patience 8/minimum loss improvement 0.0001. Each candidate restores its best validation weights.
- Training-only inverse-frequency class weights capped at 3. Default augmentation is off. Optional slight monotonic time warping occurs only inside the training epoch, preserves slot ordering and binary masks, and never changes the validation or test set. Augmented records are not counted as additional independent recordings.
- Explicit seeded training permutations and seeded initializers/dropout, CPU backend and recorded runtime/package-lock hash. Cross-platform bitwise equivalence is not promised.
- Architecture selection uses minimum best validation loss. Threshold selection uses only validation, with a predeclared utility that penalizes wrong broadcasts. If validation lacks unknown or supported examples, calibration is disabled and a clearly marked fixed pilot threshold 0.8 is used. Its rejection performance is unestablished.
- Accuracy, cross entropy, confusion matrix, per-class precision/recall/F1/support, macro metrics, unknown false accepts, supported false rejects and wrong broadcasts. Unsupported per-class rates remain null; zero-support is not reported as perfect accuracy. Macro averages include true classes present in that split and document zero-division behavior.
- Test prediction happens only after architecture/calibration selection is saved. A fresh run directory and exclusive test marker prevent accidental overwriting/re-evaluation inside that run. Across-run reuse of the same held-out set still requires experimental discipline: do not repeatedly tune against it.
- Private versioned TFJS model/weights, seven-label mapping, inference contract, training histories, prepared data snapshot, source/split hashes, config, runtime, evaluation and export reload parity. A separate Chromium parity command uses validation fixtures only. The exported contract stays `deployable: false` pending continuous-video validation and deployment approval. Unknown class 6 is explicitly non-broadcast.

### Exact commands

Run from `online-meeting-platform`:

```sh
npm run phrase:audit
npm run phrase:train -- plan
npm run test:phrase-pipeline
```

`plan` has already generated private templates in `dataset/reports/`. It does not overwrite existing templates or fill in disputed decisions. Before preparation:

1. Copy `phrase-v3-resolution.template.json` to `phrase-v3-resolution.local.json`. Set `confirmedBy` and each `keepFile` to the original source file with the confirmed correct signer. The 21 `availableSources` entries are review aids. Do not guess based on filenames.
2. Copy `phrase-v3-plan.template.json` to `phrase-v3-plan.local.json`. Fill the three selector arrays after reviewing signer/class coverage. Each selector is `{"participantId":"P001"}` or `{"participantId":"P001","sessionId":"S001"}`. Set `validationUnit` to `participant` or `participant-session`, as appropriate. The source-manifest hash must remain current.
3. Keep or copy `phrase-v3-config.template.json` to `phrase-v3-config.local.json` with predeclared settings. Do not change these based on test results.

After explicit identity confirmation, preparation is:

```sh
npm run phrase:train -- prepare dataset/phrase-training dataset/reports/phrase-v3-plan.local.json dataset/reports/phrase-v3-resolution.local.json dataset/exports/phrase-v3/prepared-v1
```

Review the generated manifest, coverage and warnings. Final training is **not started in this phase**. After approving the exact `preparedSha256` printed by preparation:

```sh
npm run phrase:train -- train dataset/exports/phrase-v3/prepared-v1/prepared.json dataset/exports/phrase-v3/run-v1 APPROVED_PREPARED_SHA256 dataset/reports/phrase-v3-config.local.json
```

Replace `APPROVED_PREPARED_SHA256` with that reviewed hash, not the source-manifest hash. Output directories must be new private directories. Check the selected architecture in `run-v1/selection.json`, then run, replacing `SELECTED_ARCHITECTURE` with `baseline`, `gru` or `lstm` from that file:

```sh
npm run phrase:train -- compare-browser dataset/exports/phrase-v3/run-v1/SELECTED_ARCHITECTURE
```

The `.private.json` comparison fixture contains participant features and must remain private alongside all exports; do not copy an entire run directory to public assets. A future deployment step should copy only reviewed inference artifacts.

### Evaluation feasibility with the current data

No split has been selected automatically. If the disputed takes are P001, a potentially useful pilot is test=P003; validation=P001/S002; training=P001/S001 plus P002/S001. This uses session-separated validation and signer-separated testing, and validation/test still lack unknown. If they are P002, training=P002, validation=P001 and test=P003 offers signer-disjoint three-way evaluation of the six supported test phrases, again without unknown validation/test support. These are conditional alternatives, not attribution decisions or frozen splits.

Leave-one-participant-out evaluation can be represented by separate predeclared plan files and fresh runs with each test participant held out. This dataset cannot support a valid seven-class LOPO sweep: the fold holding out the only unknown signer has no unknown training examples and is intentionally rejected. Other folds may have incomplete supported-class coverage or weak validation. Do not average only feasible folds and call it complete seven-class LOPO performance. With available data only, report the feasible pilot's exact class support and limitations.

### Follow-up verification

- All six pipeline tests pass, including signer/session leakage, missing training classes, source-bound identity decisions, stale hashes, unchanged feature JSON, masked augmentation and training approval gating.
- All three model architectures completed one-epoch fit/export/reload smoke checks on **synthetic test fixtures only**. These temporary files are removed after testing and never merged with participant exports.
- `PHRASE_PIPELINE_BROWSER=1 node --experimental-strip-types tests/phrase-pipeline.test.mjs`: PASS, all six tests, including actual Chromium CPU prediction parity for all three synthetic model exports at tolerance 1e-6. Chromium could not start in the restricted sandbox; rerunning the same local synthetic check with approved execution outside the sandbox passed. No external dataset or network download was used.
- Actual collected-data preparation using the incomplete templates: correctly FAILS with `Unresolved identity conflicts: explicit source-hash-bound confirmation required`, before any output directory or split is created.
- No real-data training, new recognition accuracy, final seven-class model, meeting integration or deployment is claimed.
- Final `npm run test:phrase-pipeline`: PASS, all four test files. The pipeline test also exercises complete candidate selection/calibration/test reporting/export flow on an explicitly marked synthetic baseline run, checks trained-model/export parity, and removes the run directory afterward. CLI final training rejects synthetic-purpose prepared files.
- Final TypeScript check, targeted ESLint, `git diff --check` and existing five-class prediction parity: PASS. All six participant source hashes still match the original audit. No blocked-prepare output or synthetic smoke run remains on disk. Build and meeting UI tests were not run because this phase changes offline tooling only.

## Phase 3: owner-confirmed resolution and frozen pilot dataset

The project owner's Phase 3 instruction explicitly confirms all 21 disputed recordings as **P001/S001**, retaining `bdsl-phrase-training-1795681409667-yesin-part-1.json` and excluding the corresponding wrongly attributed P002 occurrences from `bdsl-phrase-training-1795681409667-part-1.json`. Both originals remain unchanged. This confirmation supersedes the unresolved-identity status in the historical Phase 2 report above.

The source-hash-bound `dataset/reports/phrase-v3-resolution.local.json` records the owner's confirmation, its timestamp and the instruction attachment checksum, plus one confirmed original source for each of the 21 UUIDs. The source manifest still equals `ae314996da34b57513f8b8e02f81e257feca4d38d6cd8210a07808bd82881fd1`; all six original file hashes match the Phase 2 audit. No unexpected integrity conflict or invalid sample was found. The immutable source audit still describes the conflicting original copies; preparation applies the explicit resolution, and the separate resolved audit records the final retained/excluded occurrences.

### Verified frozen distribution

| Class | Training | Validation | Test | Total |
| --- | ---: | ---: | ---: | ---: |
| 0 hello | 3 | 5 | 18 | 26 |
| 1 good_morning | 3 | 5 | 6 | 14 |
| 2 good_night | 3 | 5 | 6 | 14 |
| 3 how_are_you | 8 | 5 | 6 | 19 |
| 4 i_am_fine | 8 | 5 | 6 | 19 |
| 5 good_afternoon | 3 | 5 | 6 | 14 |
| 6 unknown | 3 | 0 | 0 | 3 |
| Total | 31 | 30 | 48 | 109 |

Training contains P001/S001 (21) and P002/S001 (10). Validation contains P001/S002 (30). Testing contains P003/S003 (48). Training and validation deliberately share P001 across distinct sessions; the test signer is absent from both. All seven classes occur in training. No repeated UUID, exact feature sequence or exact raw-frame sequence exists anywhere in the retained 109 recordings. Every retained ID/participant/session/class/feature array was checked against its referenced original source record. No augmentation is generated or enabled. Exact matching cannot establish absence of undocumented near-duplicate derivatives.

Unknown has only three training takes and none in validation or test. The fixed pilot threshold remains **0.8, uncalibrated**. Unknown false-accept performance on held-out data will be unavailable; it must not be represented as zero or perfect rejection. No recognition metrics have been calculated yet.

### Freeze bundle and approval gate

Private directory: `dataset/exports/phrase-v3/prepared-v1/`.

Its prepared dataset approval hash is:

```text
54c1ecb63961a0cec2b64d60eb6bae876a1fa01075d0e81e610dd150fe2e9329
```

This is the CLI's SHA-256 of `JSON.stringify(parsed prepared.json)`, not the pretty-printed file's byte checksum. `freeze.json` separately records file-byte checksums, the source manifest, frozen configuration and relevant training/preprocessing source-code hashes.

Frozen files: `prepared.json`, `manifest.json`, `source-manifest.json`, `resolution.json`, `split-plan.json`, `training-config.json`, `resolved-audit.json`, `freeze.json`. The resolved audit includes each excluded occurrence and retained recording provenance without copying raw landmarks. All files are private/Git-ignored. Preparation also created `dataset/reports/phrase-v3-{resolution,plan,config}.local.json` and `phrase-v3-phase3-source-audit.json`. Only this document was changed in tracked source during this Phase 3 step; prior uncommitted implementation changes were preserved.

Configuration is unchanged from the predeclared defaults: candidates baseline/GRU/LSTM; seed 42; recurrent units 16; fixed dense units 16; dropout 0.2; Adam 0.001; batch 8; maximum 60 epochs; patience 8; minimum improvement 0.0001; training-only inverse-frequency class weights capped at 3; augmentation disabled; best validation weights restored. The future command references the frozen config, not a mutable working copy.

The existing `prepare` command explicitly says, **“Review the manifest and approve this exact prepared hash before train.”** The Phase 3 instruction explicitly requires stopping for that approval when the existing workflow demands it. Therefore real-data training, candidate comparison, held-out prediction, model export, performance measurement and new-model browser parity are pending approval of the hash above. No training gate was bypassed.

Actual preparation command executed successfully:

```sh
npm run phrase:train -- prepare dataset/phrase-training dataset/reports/phrase-v3-plan.local.json dataset/reports/phrase-v3-resolution.local.json dataset/exports/phrase-v3/prepared-v1
```

After hash approval, the frozen command is:

```sh
npm run phrase:train -- train dataset/exports/phrase-v3/prepared-v1/prepared.json dataset/exports/phrase-v3/run-v1 54c1ecb63961a0cec2b64d60eb6bae876a1fa01075d0e81e610dd150fe2e9329 dataset/exports/phrase-v3/prepared-v1/training-config.json
```

Before executing it, recheck the frozen bundle/source-code hashes and preserve the predeclared split, configuration and unknown limitations. Do not use test results for tuning or subsequent architecture selection. Do not refit on held-out samples or copy private fixtures to public assets. The eventual evaluated export must remain `deployable:false`; `/phrase-demo` live testing and meeting integration are later steps.

### Actual verification in this Phase 3 step

- Fresh audit and production preparation validation: PASS after applying owner-confirmed resolution; expected totals verified rather than forced.
- Original file hashes, retained identities/features, all seven training classes and exact ID/feature/raw-frame nonoverlap: PASS.
- `npm run test:phrase-pipeline`: PASS, all four test files. Its synthetic test-only model smoke is separate from the real prepared dataset.
- `npm run typecheck`: PASS.
- `npx eslint research/phrase scripts/phrase-audit.mts tests/phrase-audit.test.mjs tests/phrase-pipeline.test.mjs`: PASS.
- `git diff --check` and Git-ignore checks for private manifests/prepared features: PASS.
- Real model training/evaluation/export/browser parity: NOT RUN, pending prepared-hash approval. No held-out model predictions or accuracy claims are available. Existing authentication, backend, meeting UI, Message tab and deployed models remain unchanged.

## Phase 3 completed: approved real-data experiment

The owner explicitly approved preparedSha256 `54c1ecb63961a0cec2b64d60eb6bae876a1fa01075d0e81e610dd150fe2e9329`. This section supersedes the pending-training status above. The existing frozen trainer was executed unchanged on the real recordings; no hyperparameter, split, preprocessing or augmentation change was made. The three candidate models are trained artifacts, not synthetic smoke models.

### Integrity and executed commands

Before training, all seven frozen artifacts, all twelve frozen implementation/dependency files and all six original dataset files matched their recorded SHA-256 checksums. Prepared hash, split counts 31/30/48, source manifest, resolution and configuration matched the owner's approval. Authorization and verification were recorded privately in `dataset/reports/phrase-v3-training-authorization.local.json`. The same checks passed again after training, reporting and browser comparison. Both disputed original files remain untouched; the confirmed P001 occurrences are retained and the 21 wrongly attributed P002 copies remain excluded.

Actual training command (success):

```sh
npm run phrase:train -- train dataset/exports/phrase-v3/prepared-v1/prepared.json dataset/exports/phrase-v3/run-v1 54c1ecb63961a0cec2b64d60eb6bae876a1fa01075d0e81e610dd150fe2e9329 dataset/exports/phrase-v3/prepared-v1/training-config.json
```

Post-selection report and actual browser parity commands (success):

```sh
node --experimental-strip-types research/phrase/report.mts dataset/exports/phrase-v3/run-v1
npm run phrase:train -- compare-browser dataset/exports/phrase-v3/run-v1/lstm
npm run test:phrase-pipeline
npm run typecheck
npx eslint research/phrase scripts/phrase-audit.mts tests/phrase-audit.test.mjs tests/phrase-pipeline.test.mjs
node scripts/verify-phrase-model.mjs
git diff --check
```

The report command's stdout was saved privately as `dataset/reports/phrase-v3-training-summary.local.json`. Chromium parity ran outside the restricted sandbox with approved execution so its local browser process could start; all model/fixture data remained local, with no public hosting or deployment.

### Actual candidate comparison

All candidates ran 60 epochs under the frozen configuration. Patience did not trigger before the maximum. Each saved checkpoint is its best validation-loss checkpoint, not necessarily epoch 60. Selection used **validation loss only**, before any held-out test prediction. No alternative candidate was evaluated on the test set.

| Candidate | Parameters | Best epoch | Training accuracy | Training loss | Validation accuracy | Validation loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Temporal-mean softmax baseline | 903 | 60 | 70.97% (22/31) | 1.341989 | 60.00% (18/30) | 1.567014 |
| GRU | 7,351 | 60 | 90.32% (28/31) | 0.592617 | 40.00% (12/30) | 1.127266 |
| **LSTM — selected** | **9,671** | **54** | **83.87% (26/31)** | **0.569909** | **63.33% (19/30)** | **1.045646** |

These are inference-mode, unweighted cross-entropy losses and accuracies on restored best checkpoints. The training loop's recorded epoch training loss is class-weighted and includes dropout; it is a different measurement from the table's post-training loss. Selection's float32 validation-loss values were LSTM 1.045645475, GRU 1.127266288 and baseline 1.567013860. Small differences from the reporting table reflect tensor versus JavaScript cross-entropy arithmetic, not different checkpoints.

Actual epoch losses for every candidate are preserved in `run-v1/{baseline,gru,lstm}/training.json`, `run-v1/epoch-losses.csv` and the standalone plot `run-v1/loss-curves.svg`. The frozen trainer did not retain per-epoch accuracy. Final checkpoint train/validation accuracies were measured; an epoch accuracy curve has **not** been fabricated or reconstructed by retraining.

### Held-out P003/S003 evaluation

The selected LSTM was evaluated on all 48 recordings of the unseen signer. The post-selection report recovers per-record predictions from that same unchanged selected checkpoint and verifies exact equality with the original aggregate metrics. This repeats its forward pass for reporting only; it does not rerun model selection, compare candidate test scores or tune the model/threshold.

- Accuracy: **45.83% (22/48)**; 26 incorrect argmax predictions.
- Cross-entropy loss: **1.445336**.
- Macro precision: **44.44%**.
- Macro recall: **27.78%**.
- Macro F1: **29.79%**.

Macro metrics average the six true classes with test support. Undefined precision contributes zero to that macro; no-support recall/F1 remain null. The test is imbalanced: hello has 18 recordings, each other supported phrase has six, so overall accuracy is higher than balanced/macro recall. This is six-supported-class held-out evidence for a seven-output model, not a seven-class coverage claim.

| Class | Bangla output | Precision | Recall | F1 | Test support | Correct |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 0 hello | হ্যালো | 75.00% | 100.00% | 85.71% | 18 | 18 |
| 1 good_morning | শুভ সকাল | 66.67% | 33.33% | 44.44% | 6 | 2 |
| 2 good_night | শুভরাত্রি | 0.00% | 0.00% | 0.00% | 6 | 0 |
| 3 how_are_you | আপনি কেমন আছেন? | 25.00% | 16.67% | 20.00% | 6 | 1 |
| 4 i_am_fine | আমি ভালো আছি | 0.00% | 0.00% | 0.00% | 6 | 0 |
| 5 good_afternoon | শুভ অপরাহ্ণ | 100.00% | 16.67% | 28.57% | 6 | 1 |
| 6 unknown | Non-broadcast rejection class | N/A for unknown detection | N/A | N/A | 0 | N/A |

For unknown, the classifier emitted nine unknown argmax predictions on supported signs; its precision among those predictions is numerically 0/9. With zero true unknown examples, independent unknown recognition/rejection recall, F1 and false-accept rate are unavailable. They are not reported as perfect performance.

Confusion matrix, rows=true and columns=predicted, using IDs 0–6 in vocabulary order:

```text
         0   1   2   3   4   5   6
0       18   0   0   0   0   0   0
1        2   2   0   0   2   0   0
2        0   0   0   0   2   0   4
3        0   0   0   1   0   0   5
4        4   1   1   0   0   0   0
5        0   0   1   3   1   1   0
6        0   0   0   0   0   0   0
```

Every correct and incorrect test prediction, confidence, complete probability vector, sample UUID and original source reference is in the private `run-v1/test-predictions.private.json`. Prominent errors include good_night→unknown (4), how_are_you→unknown (5), i_am_fine→hello (4) and good_afternoon→how_are_you (3). These errors were observed after selection and were not used for retuning.

### Fixed confidence policy and generalization

Threshold remains **0.8, uncalibrated**, because validation has no unknown examples. Unknown argmax is always rejected regardless of confidence.

| Selected LSTM policy result | Validation (30) | Held-out test (48) |
| --- | ---: | ---: |
| Accepted correct phrases | 7 (23.33%) | 6 (12.50%) |
| Rejected supported phrases | 23 (76.67%) | 42 (87.50%) |
| Accepted incorrect phrases | 0 | 0 |
| Wrong accepted phrase rate, denominator=all supported samples | 0/30 | 0/48 |
| Independent unknown false-accept rate | Unavailable | Unavailable |

All six accepted test predictions are hello. Their confidences range approximately 0.827–0.858. Six of six accepted captions were correct, but this small, hello-only subset is not evidence of reliable general phrase recognition. Sixteen additional correct argmax predictions were rejected for insufficient confidence; all 26 wrong predictions were rejected. No confidence threshold was changed after seeing these results.

The selected model's train/validation/test accuracies are 83.87% / 63.33% / 45.83%, showing a substantial generalization gap. The LSTM's best validation epoch was 54; validation loss rose to 1.393190 at epoch 60, and the best epoch-54 checkpoint was restored. The GRU's 90.32% training versus 40.00% validation accuracy is another strong overfitting/generalization warning. Validation shares signer P001 with training across sessions; test uses only one unseen signer. The current model is a limited pilot, **not ready for automatic meeting captions**. No extra experiment, threshold tuning or full-data refit followed these test results.

### Export, parity and performance

Selected private model: `dataset/exports/phrase-v3/run-v1/lstm/`.

- Native TFJS Layers model; Masking → LSTM(16) → Dropout(0.2) → Dense(16, relu) → Dense(7, softmax).
- Float32 input `[batch,32,128]`; `phrase-frame-index-v1`; vocabulary `bdsl-phrase-v3-pilot-v1`; fixed seven-class order and Bangla labels.
- `model.json` plus `weights.bin`: **41,348 bytes total** (about 40.38 KiB), 9,671 parameters. This excludes private fixtures, histories and release metadata.
- `labels.json`, `inference-contract.json`, frozen `training-config.json`, and self-contained `release-manifest.json` record the vocabulary, Bangla mapping, unknown non-broadcast policy, uncalibrated threshold, dataset/split/config provenance and evaluation results. `deployable:false` and `deploymentApproved:false` remain explicit.
- Model SHA-256: `24529ff66ae7ef2d5e65df9dabd2c95a35afbdd891ab7403bf5624d324d06318`.
- Weights SHA-256: `ab7fd7f227281df4ae70f78cc8916e009c026d921a02c7dbedc3b56231c969a3`.
- Trained model→export probability parity: PASS, maximum difference **0** on all 30 validation inputs.
- Export reload parity: PASS, maximum difference **0**.
- Actual Chromium CPU versus Node CPU parity: PASS, maximum difference **0**, tolerance 1e-6, all 30 validation inputs. Report: `lstm/browser-parity.json`.
- Warm Node v22.16.0 / TFJS 4.22.0 CPU inference, one `[1,32,128]` validation input, 10 warmups and 100 timed synchronous readbacks: median **5.027 ms**, mean **5.033 ms**, p95 **5.549 ms**, range **4.421–7.225 ms**. Tensor count stayed 8→8 over timed calls. This excludes camera capture, MediaPipe, preprocessing, segmentation and network; it is not a live-recognition FPS measurement or a mobile/browser latency benchmark.

The release's final parity and integrity summary is `run-v1/verification-final.json`. The original `run-v1/parity.json` is the training-time snapshot and lists browser status as pending; the subsequent actual result is in `lstm/browser-parity.json` and the finalized verification/release manifests. No training-time evidence was rewritten to fabricate a different chronology.

### Files, verification and next step

New source: `research/phrase/report.mts`, a post-selection-only report/curve/per-record/latency utility. Existing frozen training and preprocessing sources were not edited. Updated tracked documentation: this file. All other new artifacts are private under `dataset/exports/phrase-v3/run-v1/` or ignored `dataset/reports/`; no public assets were changed. The run includes all three candidates' model/weights/training histories, selection, aggregate evaluation, parity/completion records, analysis, test prediction details, epoch CSV and loss plot. All prior uncommitted workspace changes were preserved.

Verification: pipeline tests PASS (four files), TypeScript PASS, targeted ESLint PASS, original five-class model prediction parity PASS (maximum difference 5.960464477539063e-8), frozen/source/model integrity checks PASS, Git-ignore checks PASS and `git diff --check` PASS. No meeting/browser UI regression suite or production build was run because this phase changes offline reporting and private artifacts only. Actual browser model parity ran successfully; this does not establish live-camera accuracy.

Next recommended step is an explicitly selectable **private local model import** in the existing `/phrase-demo`, accepting model JSON/weights plus label/contract metadata without moving private fixtures into `public`. The current loader still requires five outputs, so the seven-output artifact is not a drop-in replacement. Preserve the current five-class mode, enforce the seven-class input/handedness contract, suppress unknown/rejected outputs, and first test controlled start/stop recordings and local videos with raw probabilities and hand-quality diagnostics. Evaluate repeated signs, partial signs, idle movement and unknown gestures before considering continuous segmentation. Keep the 0.8 uncalibrated threshold for this evaluated version; any later tuning must use validation/pilot material rather than repeatedly optimizing against P003 test results. No new collection is assumed or required to complete this phase. Meeting integration, the Message tab and deployment remain untouched.

## Phase 4 — exploratory template recognition and private live demo

This phase follows explicit authorization to use **all 109 real recordings** for exploratory development and a separately versioned application model. It does not replace or reinterpret Phase 3's 45.83% held-out accuracy. Every byte of `run-v1/` and `prepared-v1/` was inventoried before experimentation and verified unchanged afterward. The preserved inventory is `dataset/exports/phrase-v4/experiment-v1/preserved-phase3.json`. No participant original, deployed model, meeting component, authentication code or backend was modified.

### Failure investigation: measured evidence and limits

The original evaluated model had only 31 training takes, with three examples each for four supported classes and unknown, and eight each for two classes. Training and validation shared P001 across sessions; testing introduced P003. Three unknown recordings from one signer cannot define an open-set boundary. Phase 3's train/validation/test gap, zero test recall for good_night/i_am_fine and hello-only accepted captions demonstrate insufficient practical recognition, regardless of parity or software tests.

Actual source landmarks and exported values were inspected and revalidated. The raw sequences contain 57–89 frames and 4–6-second recordings, reduced to 32 rows by v1. This can compress short motion details; numerical parity establishes agreement, not that this representation is optimal. Raw timing is close to uniform, so frame-index versus measured-time sampling alone is not established as the principal cause. The new comparison changes geometry and sampling together; it is not an isolated ablation of either.

| Signer | Recordings | Duration | Raw frames | Mean median-palm scale | Mean one-hand-frame fraction | Mean missing-frame fraction |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| P001 | 51 | 4–6 s | 58–89 | 0.11658 | 56.04% | 7.00% |
| P002 | 10 | 6 s | 84–87 | 0.11281 | 56.15% | 2.68% |
| P003 | 48 | 4 s | 57–61 | 0.11590 | 69.35% | 3.73% |

Palm scales are fairly similar in aggregate; absolute hand size alone does not explain the failure. Signing speed, one/two-hand availability and missing-hand transitions differ. Mean presence transitions per recording are about 4.76, 7.60 and 4.04 for P001/P002/P003. Original v1 uses a first-valid wrist origin and whole-recording maximum-coordinate scale, blending hand shape, relative hand position and motion into one normalized feature space. The experimental representation makes these components explicit while preserving direction and physical hand identity.

The original recurrent Masking layer masks fully zero rows; it does not independently mask a missing hand inside a partially populated row. Missing-hand coordinates/presence are valid features, not a tensor-padding bug. No left/right export mismatch, duplicate leakage or raw/features inconsistency was found. Landmark-only recordings lack body/face context, and discarded low-handedness-confidence detections cannot be recovered from these exports. Semantic consistency and correctness of the provisional sign definitions cannot be established from landmark arrays alone; no expert semantic validation is claimed.

### Manageable candidate set and versioned representation

Three small-data methods were actually evaluated: original `[32,128]` features with DTW; new geometry/motion features with aligned nearest-template matching; and the same new features with DTW. This compares the existing representation, a speed-sensitive baseline and monotonic speed alignment without adding another deep model or dependency. The Phase 3 neural baselines remain available as evaluated references. SVM/CNN/bidirectional recurrent variants were considered but not implemented without evidence justifying more fitting complexity on 109 takes.

New preprocessing contract: **`phrase-geometry-motion-v1`, float32 `[32,143]`**, raw landmarks required. The original `phrase-frame-index-v1` contract is untouched.

- Uniform measured-time sampling to 32 frames; no interpolation over gaps exceeding 250 ms; existing raw finite/coverage checks reused.
- Shared median wrist-to-middle-MCP palm distance as scale. Each hand has 63 wrist-relative coordinates, three wrist displacements relative to its own first accepted wrist, three consecutive-frame displacements, and a presence mask (70 features per hand).
- Three right-minus-left wrist coordinates preserve inter-hand relationships. Missing hands and between-hand coordinates are zero when unavailable.
- Original axes and physical hand identity retained; z is weighted by 0.5. No mirroring, hand swapping, sequence reversal or arbitrary spatial rotation. Finger geometry remains represented directly rather than through unverified angle transformations.
- DTW uses a fixed band of eight frames, bounded component costs and fixed geometry/motion/presence weights. These are explicit engineering choices, not learned semantic invariances.

No augmentation was used. DTW supplies monotonic temporal alignment without inventing independent takes or perturbing finger geometry. Spatial noise/viewpoint augmentation was deferred because label preservation could not be verified. All candidate transforms are sample-local; no validation/query-wide normalization statistics are fitted.

### Reproducible exploratory development results

The protocol, three candidates, match-radius rule, margin and selection utility were saved in `experiment-v1/predeclared.json` before candidate results. Whole participants are held out in three cross-signer folds; whole participant/session groups are held out in four cross-session folds. Exact source duplicates were resolved before splitting, and no augmented derivatives were introduced. Each fold derives match radii from **training-only**, same-class leave-one-record-out nearest distances: 95th percentile ×1.25, floor 0.005. Relative class margin is fixed at 0.06. Unknown templates are used only when present in that fold's training data. Holding out P001/P001-S001 leaves no negative training examples; those folds explicitly use supported templates plus distance/margin rejection, not fabricated seven-class training coverage.

Selection maximizes mean cross-signer fold utility: correct-caption coverage −3×wrong-caption rate −3×unknown false-accept rate, breaking ties by macro F1. All three utilities are negative; the winner is best among these candidates, not evidence of safe automatic captions. Because P003 was already observed in Phase 3, **all Phase 4 selection and evaluation are exploratory**.

| Method | Cross-signer accuracy | Macro F1 | Correct-caption coverage | Wrong-caption rate | Supported rejection | Mean-fold utility |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original features + DTW | 51.38% | 39.86% | 45.28% | 31.13% | 23.58% | −0.58194 |
| Geometry + aligned KNN | 55.05% | 43.57% | 43.40% | 8.49% | 48.11% | −0.78889 |
| **Geometry + DTW — selected** | **61.47% (67/109)** | **52.05%** | **45.28% (48/106)** | **10.38% (11/106)** | **44.34% (47/106)** | **−0.12361** |

Caption/rejection percentages use 106 supported recordings; accuracy/macro metrics include the three unknown queries. The selected model's cross-signer macro precision/recall are 59.45% / 50.48%. Unknown false accepts are **1/3** for both DTW candidates and **3/3** for aligned KNN; this tiny, previously observed, single-signer negative sample is not an independent open-set estimate. Argmax unknown recall is 0/3 for the selected method; rejection gates prevent two of these three gestures from becoming captions.

Including the one unknown false accept, these exploratory folds would emit 60 captions: 48 correct and 12 wrong. Thus 20% of emitted captions are wrong in this development protocol. This explicitly limits suitability for automatic meeting captions despite improved template matching.

Selected cross-signer folds: P001 50.98% (51 takes), P002 80.00% (10 takes, only two supported classes), P003 68.75% (48 takes). The new P003 fold trains on 61 recordings, rather than Phase 3's 31, and was used in development; it is not a fair independent replacement for the original held-out result.

Cross-session aggregate accuracy is 65.14%, macro F1 55.91%, correct coverage 55.66%, wrong-caption rate 13.21%, rejection 31.13%. This protocol mixes same-signer and unseen-signer folds. P001's two held-out-session folds specifically yield 11/21 and 19/30 correct (30/51, 58.82% combined), with P001's other session available in training. These are same-signer/different-session exploratory results, not the cross-signer estimate.

Selected cross-signer per-class precision/recall/F1/support:

```text
hello           .7429  1.0000  .8525  26
good_morning    .6364   .5000  .5600  14
good_night      .8571   .4286  .5714  14
how_are_you     .5833   .3684  .4516  19
i_am_fine       .4667   .7368  .5714  19
good_afternoon  .8750   .5000  .6364  14
unknown         .0000   .0000  .0000   3
```

Cross-signer confusion matrix (rows true, columns predicted, class IDs 0–6):

```text
26  0  0  0  0  0  0
 4  7  0  1  1  1  0
 2  0  6  3  3  0  0
 2  0  1  7  8  0  1
 0  0  0  0 14  0  5
 1  4  0  1  1  7  0
 0  0  0  0  3  0  0
```

All fold memberships, training-class coverage, radii, per-query decisions, metrics, matrices and actual raw-sequence statistics are private in `experiment-v1/development-results.private.json`. No new untouched holdout or unbiased generalization claim is available.

### Full-data experimental application model

Selected approach: nearest-template **geometry/motion DTW**, storing all 109 real sequences once (26/14/14/19/19/14/3 by class). Fitting consists of extracting the versioned features, retaining templates and fitting training-only nearest-neighbor class radii; there are no neural epochs. Negative templates participate in matching but never emit captions. This is a separately versioned application candidate, not a retrained or overwritten run-v1 model.

Private import file: **`dataset/exports/phrase-v4/experiment-v1/application-model.private.json`**, 6,230,673 bytes (compact JSON). Its self-contained version is `phrase-v4-geometry-dtw-full109-v1`; the detailed contract is in `application-contract.private.json`. These templates encode participant landmark features and must remain private, including in future deployment decisions.

Full-data resubstitution is 109/109 correct, with all 106 supported self-matches accepted and all three known negative templates suppressed. **This is expected template memorization, not recognition accuracy.** A separate continuous replay diagnostic adds artificial initial/final holds to the same training recordings: 108 completed events, 105 correct accepted events, no wrong accepted events. These padded training-data diagnostics verify segmentation plumbing only and cannot establish natural signing or live accuracy.

Actual Chromium execution of the shared raw preprocessing and DTW inference matched Node on eight real training sequences: maximum feature error **0**, distance error **0**, identical class and acceptance decisions. Final browser inference times for those eight windows were about 7.5–13.6 ms; this is a small desktop benchmark excluding tracking/segmentation/capture and not a real-time FPS claim. A separate production-page test imports the actual private model and replays a real training take. Deliberately changing its expected scoring label leaves recognition unchanged.

### Existing /phrase-demo implementation and physical test instructions

The existing page now has **Model mode → Private experimental model**. Default remains the original five-class recognizer. Switching modes unmounts the old session, releases its camera/model and discards its unfinished sequence. No new page, meeting integration or Send/broadcast operation was added.

1. Start the application normally (`npm run dev` in the frontend) and open `/phrase-demo` on localhost.
2. Choose **Private experimental model**, then choose the local `application-model.private.json` file above. No source-code editing, model upload or public asset copying is required.
3. Keep **Controlled recording first**. Start the camera, keep both hands visible, click **Start Controlled Recording**, perform one complete supported phrase naturally, then **Finish Controlled Recording**. Try each of the six phrases. Expected phrase is an optional scoring label and never enters prediction.
4. Stop the source, choose **Automatic continuous recognition**, and start again. Move into a sign, finish it, then pause about half a second. Accepted phrases appear automatically in **Automatic Bangla text**. Idle/no-hand frames do not generate captions. A fresh movement after rearming can produce the same phrase again intentionally; holding a pose does not continuously repeat it.
5. Inspect raw/accepted hands, handedness confidence, detector FPS, sequence coverage/duration, segmentation state, motion, top class scores/distances, rejection reason, inference time and accepted Bangla text. Scores are match evidence, not calibrated probabilities. Download the optional local trial summary if useful.
6. For local video, stop the source, select the file and use controlled mode first. Source timestamps are retained at 0.25×/0.5× playback; slower playback is diagnostic, not proof of live throughput. Automatic video recognition requires a natural pause at the end; an unfinished final movement is discarded.
7. For run-v1 comparison, import its `model.json`, `weights.bin`, `labels.json` and `inference-contract.json` together from `dataset/exports/phrase-v3/run-v1/lstm/`. It retains the original 0.8 threshold and `[32,128]` preprocessing. This leaves its files and evaluated results untouched.

Automatic segmentation uses 350-ms pre-roll, 120-ms motion onset, 550-ms quiet ending (300 ms no-hand), 250-ms quiet rearming, 850-ms minimum movement, an eight-second maximum and gap-reset safeguards. These are engineering heuristics; static poses, compound phrases with long internal pauses and occlusions remain failure cases. Unknown, out-of-radius, ambiguous, idle, missing-hand and invalid sequences are rejected locally. Distance/margin rejection cannot guarantee rejection of every unsupported gesture. Physical webcam testing remains necessary; no remote test can establish the owner's live signing accuracy.

### Verification, artifacts and reproducibility

Actual commands:

```sh
node --experimental-strip-types research/phrase-experimental/experiment.mts
node --experimental-strip-types research/phrase-experimental/browser-parity.mts
node --experimental-strip-types research/phrase-experimental/replay.mts
node --experimental-strip-types --test tests/phrase-experimental.test.mjs tests/phrase-camera.test.mjs tests/phrase.test.mjs tests/phrase-training.test.mjs tests/phrase-pipeline.test.mjs
npm run typecheck
npm run build
PHRASE_LOCAL_ASSETS=1 COLLECTION_CAMERA=1 PHRASE_VIDEO=1 npx playwright test --config playwright.phrase.config.ts
```

The experiment command refuses overwriting an existing output. For an explicitly new exploratory run, pass a new path under `dataset/exports/phrase-v4/`. The existing Phase 4 result remains versioned, and Phase 3 remains immutable. No new dependencies were installed.

Unit checks pass for geometry translation/scale compatibility, hand-direction preservation, mask/finite checks, DTW self-distance, ambiguity/distance/negative rejection, idle/no-hand segmentation, one event per movement, intentional repeated gestures, stale timestamps, long-movement rejection and camera gap resets. Existing camera lifecycle, preprocessing, phrase collection and training pipeline checks also pass. TypeScript and targeted lint pass; production build passes.

Production Chromium suite: **8/8 PASS**, including original five-class initialization, existing collection behavior, private application/evaluated-model import, scoring independence, actual MediaPipe on real local video, continuous no-hand rejection and camera-track cleanup on mode switch. Synthetic no-hand camera tests establish lifecycle/rejection behavior, not sign accuracy. The available `good_morning.mp4` trained the original five-class pilot; its independence from later JSON takes is unestablished, so it is not a held-out recognition benchmark. The new experimental model was exercised on it with actual MediaPipe, not mocked landmarks.

A targeted diagnostic rerun recorded the actual result for that video: expected from filename **শুভ সকাল**, actual **Rejected — no caption**, reason **Ambiguous between phrases**. It processed 34 frames over 4.78 seconds of source time with 91% hand coverage (6.9 source FPS at 0.25× playback, roughly 1.7 wall-clock processed FPS in this software-rendered headless environment). An earlier execution accepted a template match with 30 frames; its class was not logged, so no claim of a correct video prediction is made. This variation and the rejection show that a passing execution test is not successful practical recognition, and physical-camera performance is unresolved. The eight browser checks assert execution, privacy, lifecycle and deterministic raw-landmark inference; they deliberately do not assert the real video's label correctness.

The first browser attempt using the CDN timed out in three detector/video tests (5/8 passed). The successful rerun used **test-only** CDN interception serving the installed, identical pinned MediaPipe WASM/model bytes. Landmark detection, preprocessing and predictions remained real. Production retains the existing pinned CDN configuration and needs those assets reachable on first load. Browser/session checks also encountered the unavailable local Express auth server; no authentication implementation was changed.

Created source files: `research/phrase-experimental/{experiment.mts,browser-parity.mts,replay.mts}`, `src/@modules/phrase-recognition/experimental/{features.ts,templates.ts,segmenter.ts,local-engine.ts}`, `src/@modules/phrase-recognition/components/ExperimentalPhraseDemo.tsx`, `tests/phrase-experimental.test.mjs`, `e2e/helpers/mediapipe-assets.ts`. Modified: the existing PhraseDemo wrapper, phrase-demo/collection E2E tests, package scripts and this document. The collection E2E change only adds optional local asset routing; production research capture is unchanged. Private model, comparison, replay and parity artifacts are under `dataset/exports/phrase-v4/experiment-v1/`; none are public or committed.

The remaining product gate is physical controlled/live testing of all six phrases, repeats, idle/unsupported movements and natural phrase boundaries. The exploratory wrong-caption and unknown false-accept results prevent claiming production readiness. Do not enable meeting broadcasts or change the working Message/Sign Message tabs based on software tests alone.

## Phase 5 — local experimental meeting recognition (2026-11-29)

This phase adds automatic phrase captions to the **active** meeting implementation,
behind `NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS=1`, only under `next dev`, only on
localhost/127.0.0.1/[::1]. The default is static alphabet composition. Production
builds disable the experimental meeting mode even when the flag is set.
No deployment or retraining was performed.

### Delay diagnosis and conservative boundary comparison

The previous automatic segmenter did not wait for 122 frames. It required motion
onset for 120 ms, retained up to 350 ms of pre-roll, and waited 550 ms after the
last above-threshold movement (300 ms with missing hands). The 8-second/160-frame
limit discards an overlong automatic movement; it does not force its prediction.
Controlled recording instead waits for Finish or its recording limit. At 14.8 FPS,
82 frames over 5.48 seconds are consistent with collection time, while the reported
12 ms classification is a small part of it. Without the user's physical-camera
landmark trace or annotated video, natural sign duration cannot be separated from
jitter/continued hand movement or controlled-recording delay for that screenshot.

The meeting offers 450 ms of quiet evidence, with the original 550 ms fallback.
The demo keeps 550 ms by default and now offers the same comparison. Motion
threshold, onset, pre-roll, brief-pause protection, minimum duration/activity,
rearming, gap resets, overlong rejection and classification thresholds are retained.
No early partial-sign prediction or speculative caption is sent. This is a
conservative end-wait adjustment, **not a learned or adaptive segmentation model**.
Continued above-threshold jitter can still delay completion, and an internal pause
longer than the selected wait can split a sign. Physical boundary validation remains
necessary; use 550 ms if 450 ms cuts a phrase short.

`research/phrase-experimental/phase5-diagnostics.mjs` replays all 109 training
recordings with artificial first/last holds. These are exploratory, in-sample
engineering checks, not independent accuracy or physical latency measurements:

| End evidence | Events | Correct accepted | Wrong accepted | Median preprocessing | Median / p95 DTW |
| --- | ---: | ---: | ---: | ---: | ---: |
| 550 ms | 108 | 105 | 0 | 0.760 ms | 6.778 / 10.626 ms |
| 450 ms | 109 | 106 | 0 | 0.701 ms | 6.399 / 8.336 ms |

Among 108 paired events, median and p95 boundary savings were both 134 ms because
of sampled frame boundaries. These values measure replay timestamps, not wall-clock
webcam or receiver latency. They do not establish a statistically safe live improvement.
The runtime displays observed detector FPS, raw/accepted hands, handedness confidence,
tracker initialization, preprocessing, classification, publication time, and elapsed
motion-to-emission evidence. That motion boundary is a heuristic, not annotated human
sign completion. Publication time is SDK completion and does not prove receiver render.

### Good Afternoon diagnostic findings

No model, feature representation, class radius or ambiguity threshold was changed.
`phase5-afternoon.mjs` checks all 14 afternoon recordings while excluding the query's
own template. This is training leave-one-recording-out sensitivity analysis; other
recordings from the same signer/session remain available.

* Original: 11/14 correct nearest class, 9/14 correct accepted, 1 wrong accepted
  (Good Morning). Two correct nearest matches are ambiguous, with relative margins
  0.03834 and 0.03913, below the unchanged 0.06 requirement; How Are You is their
  closest competitor (distances about 0.231 vs 0.240).
* Other incorrect nearest classes include I Am Fine and Good Night, rejected by
  their class radii. Training-derived afternoon radius remains 0.6276906417.
* Uniform half-speed and double-speed timestamp variants have identical class and
  acceptance counts. Temporal normalization already handles uniform speed changes;
  this does not test nonuniform movement or physical signing technique.
* Removing the first 10% gives 10 correct nearest/10 correct accepted but **2 wrong
  accepted**; removing the final 10% gives 11/10 with 1 wrong accepted. Cropping is
  not a demonstrated safe fix and was not introduced.
* Previously saved exploratory cross-signer evaluation has 7/14 correct argmax,
  5 correct accepted and 3 wrong accepted; cross-session has 7 correct accepted
  and 6 wrong accepted. These reused development results are not a fresh holdout.

The templates exhibit overlap and boundary sensitivity. There are no annotated
physical recordings of the reported failures to establish a unique cause. Keeping
rejection is safer than globally lowering the margin. Unknown coverage is still
only three recordings; independent unknown-rejection performance is unavailable.

### Meeting implementation and privacy

`src/app/meeting/[roomId]/page.tsx` uses its updated MeetingPageCopy and the updated
MeetingRoomCopy/ConnectedMeetingCopy path. Legacy meeting components were not changed.

* `experimental/meeting-runtime.ts`: shared geometry/DTW functions, completed-motion
  recognition, coverage rejection, bounded rate state, UUID per intentional event,
  no pending-event queue/retry, stop guard, tab-memory private model cache and gate.
* `experimental/useMeetingPhrases.ts`: lifecycle outside the sidebar, serialized
  start/disposal, local camera availability/connection gating, model import and
  diagnostics. It attaches an offscreen video to the existing local LiveKit track.
* `research/hand-tracker.ts` and `phrase-recognition/camera.ts`: optional borrowed
  video input; reuse research MediaPipe settings, scheduling and phrase handedness.
  The borrowed path calls no getUserMedia and never stops the meeting-owned track.
  Camera resolution is inherited from LiveKit, not renegotiated by recognition.
* `ConnectedMeetingCopy.tsx`: minimal static/automatic selector and import controls
  inside Sign Message, enabled only by the development gate. Mode switching is
  disabled during recognition so the static and phrase loops cannot run together.
* `MeetingSidebarCopy.tsx`: captions now render in Sign Message. The typed Message
  form and chat transport are unchanged. Static manual draft and Send remain.
  `captions/updated/CaptionPanelCopy.tsx` opens its existing caption details by default
  so accepted captions are visible on arrival without expanding the panel.
* `experimental/segmenter.ts`: configurable 300–600 ms end wait with 550 ms default,
  plus last-motion timestamp for honest boundary diagnostics.
* `ExperimentalPhraseDemo.tsx` and `experimental/local-engine.ts`: comparison wait
  selector and sharing the imported application model with this tab's meeting cache.
* `browser-parity.mts`: optional output destination, so Phase 5 parity results do not
  overwrite the Phase 4 artifact. New scripts: `phase5-diagnostics.mjs` and
  `phase5-afternoon.mjs`; new unit tests `tests/meeting-phrases.test.mjs`, added
  borrowed-camera test in `tests/phrase-camera.test.mjs`; real meeting fixture test
  `e2e/meeting-phrase.spec.ts`, isolated API adapter `e2e/helpers/meeting-api.mjs`,
  and `playwright.meeting-phrase.config.ts`. Package scripts expose dev/test commands.

The model remains `dataset/exports/phrase-v4/experiment-v1/application-model.private.json`,
6,230,673 bytes, version `phrase-v4-geometry-dtw-full109-v1`, SHA256
`32582717f1b59e26632a6aa4f45a348a1691b54a0100ca56882813824c0b15f3`.

The sender imports the file with the existing browser File API; it is never placed
in public, uploaded or served by a new endpoint. A validated model reference is
cached in module memory for this tab and reused on toggles and camera/reconnection
sessions. Reload requires import again. No IndexedDB, localStorage or backend
model storage was introduced. Only the sender imports it. Receivers receive text.
Private imports use the seven-class vocabulary and geometry `[32,143]` representation,
which still invokes the original `[32,128]` preprocessing validation. Original
left/right assignment, presence masks, temporal resampling and both representations
are unchanged. The original five-class GRU and 36-character static artifacts are
unchanged. All 38 files in the preserved Phase 3 inventory and all six raw source
hashes were verified unchanged.

Accepted events use `useMeetingCaptions` and the existing reliable
`bdsl.captions.v1` transport, authoritative room identities, UUID deduplication and
local echo after SDK publication. The runtime respects five events per ten seconds
and has one pending publication at most; it does not queue stale captions for later.
Stopping cancels further inference/publication. A packet already handed to LiveKit
before disable may still arrive afterward. Delivery failure requires signing again;
there is no automatic retry or retained automatic draft. Deliberately repeated signs
can send identical text with distinct UUIDs after a new complete movement.

### Verification commands and scope

* `node --experimental-strip-types --test tests/*.test.mjs`: **144/145 pass**.
  The one existing failure is `tests/foundation.test.mjs`, which expects invalid
  authentication return paths to fall back to `/dashboard`; current untouched
  `auth/libs/return-path.ts` returns `/`. Authentication was deliberately preserved.
  The CLI child-process tests need an environment permitting subprocesses; the
  initial restricted-sandbox run failed that test too, and its unrestricted run passes.
* Targeted phrase, experimental segmentation/runtime, camera/research lifecycle,
  caption/dedup/draft, static and five-class model regression files pass. Synthetic
  runtime cases cover idle, missing hands, incomplete signs, unknown/distant matches,
  repeated events, disabled mode, pending-send suppression and rate limits. Gate tests
  cover production-even-with-flag, disabled flag and non-localhost rejection.
* `node --experimental-strip-types research/phrase-experimental/browser-parity.mts
  dataset/exports/phrase-v5/local-integration-v1/browser-parity.json`: **8/8** real
  training sequences match in actual Chromium; feature error **0**, distance error
  **0**, same label/acceptance. Observed DTW times **7.6–13.8 ms**. Not live accuracy.
* `PHRASE_LOCAL_ASSETS=1 COLLECTION_CAMERA=1 PHRASE_VIDEO=1 npx playwright test
  --config playwright.phrase.config.ts`: **8/8 production browser tests pass**.
  The test-only local-assets routing uses installed, pinned MediaPipe bytes. The
  production CDN configuration is unchanged. The real Good Morning video diagnostic
  was **rejected as ambiguous**, 24 frames/88% hand coverage/4.8 source FPS/4.82 s at
  slowed playback. It is neither a physical webcam benchmark nor evidence of correct
  real-video classification. An optional session check logged the unavailable normal
  API during these isolated page tests; tested page assertions still passed.
* `npm run typecheck`, targeted ESLint and `npm run build`: **pass**.
  The first sandboxed build could not bind its worker socket; the permitted local
  build passes. No dependencies were added.
* `npm run test:meeting-phrases`: uses a temporary database and accounts with the
  **actual configured LiveKit service**, active server factory and current approval
  flow. `e2e/helpers/meeting-api.mjs` adapts the old test executable's obsolete
  `createApp` import to active `createAppCopy` in a temporary file, without editing
  backend sources. It requires existing backend dependencies, LiveKit credentials,
  local mongod and Chrome. Test data/rooms are cleaned up by the existing harness.
  MediaPipe output is replaced **only in intercepted test JS** with local recording
  landmarks. The actual camera attachment, segmenter, geometry, DTW, React hook,
  caption publisher, LiveKit delivery and receiver rendering run. There is no
  recognition injection API in production application code.

Private diagnostic outputs are under
`dataset/exports/phrase-v5/local-integration-v1/`, ignored by Git. They include the
replay outcomes, afternoon sensitivity analysis and Chromium parity. They must
remain private. No independent unknown-rejection benchmark or independent new
signer evaluation was created in this phase.

### Local physical meeting test

From the workspace root, start the existing backend in one terminal (existing
MongoDB/session/LiveKit environment configuration is required):

```bash
cd /home/yeasin/Desktop/personal-project/video-conference/online-meeting-platform-server
npm run dev
```

In another terminal:

```bash
cd /home/yeasin/Desktop/personal-project/video-conference/online-meeting-platform
npm run dev:meeting-phrases
```

Equivalent frontend command:
`NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS=1 npm run dev -- --hostname localhost --port 3000`.
The existing frontend API setting must point to the local backend (normally
`http://localhost:5000/api`). No environment file was changed during Phase 5.
Use **http://localhost:3000/dashboard**; if registration returns you to the homepage,
open that dashboard URL again. Create a meeting and join with the camera enabled.
In an incognito window, sign in as another participant and open the meeting link;
the host must click **Accept**. The receiver can leave their camera off to avoid
webcam exclusivity on computers with one camera.

On the sender: open the existing Message icon, choose **Sign Message**, select
**Experimental automatic phrases**, import
`dataset/exports/phrase-v4/experiment-v1/application-model.private.json`, and press
the existing **hand button**. Perform one full supported sign, then hold still or
relax for about half a second. Accepted Bangla text sends automatically. No Record,
confirmation or Send is required. The receiver opens **Sign Message**, with no
model import. Close the sender sidebar or switch to Message to verify continued
recognition. Use the hand button to stop; switch back to static mode only after
stopping. Choose **550 ms original fallback** before restarting if 450 ms cuts
internal pauses short. `/phrase-demo` also retains controlled and automatic
comparison/testing, local video and landmark overlay.

The development flag does not enable this mode under `npm run start` or production
builds. Local localhost restrictions mean this is not a deployed multi-device
recognition rollout. Existing static composition and typed chat remain available.

### Remaining production work

Physical webcam accuracy, annotated sign-end-to-remote latency (including median/p95),
long meeting CPU/memory behavior, varied cameras/signers/backgrounds, natural pauses,
Good Afternoon improvements and independent unsupported-gesture rejection remain
unvalidated. The 0.5–1 second goal is not established by training replay or packet
samples. MediaPipe cold initialization and CDN availability can add startup delay;
it is distinct from steady-state sign recognition. Browser tabs can throttle camera
processing in the background. No model or meeting deployment is authorized by this
implementation report; keep the mode experimental and default disabled.

### Final actual meeting and production check results

The final two-context test passed in **1.3 minutes** (test body about 1.2 minutes):
**five accepted Hello events** ran through geometry/DTW and the actual LiveKit caption
publisher. Receiver observations verified Bangla text, authenticated sender name,
one local echo, intentional repetition, continued recognition with the sidebar closed,
Message-tab isolation and typed-message delivery. A real recorded unknown-class
sequence and an incomplete sequence produced no caption. The fake camera's empty
frames also produced none. These are deterministic landmark software checks, not
an accuracy claim for unknown physical gestures.

The same run verified camera mute/resume, receiver page reload/rejoin with fresh
caption history, and recovery after explicitly closing the sender's actual LiveKit
signaling socket: a new external signaling socket opened and another accepted
caption arrived. Audio bytes and decoded video frames continued advancing, and
recognition did not request a second webcam stream. Disable prevented further
captions. Static/manual controls and both original model artifacts are retained;
this test does not claim physical static-alphabet performance.

Three final-run sender publication-timestamp-to-receiver-DOM observations were
**103, 95 and 79 ms** (same-machine wall clock, actual configured LiveKit service,
deterministic landmarks). The previous passing run observed 104, 94 and 79 ms.
They include SDK publication, transport, receive and React DOM insertion; they do
not isolate network-only time, human sign completion, compositor paint or reader
perception. No robust transport p95 or physical end-to-end median/p95 is claimed
from these few observations. Tracker initialization/FPS can be read in the sender
controls; no sustained physical-meeting CPU/memory measurement was performed.

A temporary production server returned **200** for `/phrase-demo`, **404** for
`/dataset/exports/phrase-v4/experiment-v1/application-model.private.json`, and **404**
for `/application-model.private.json`. Gate unit tests and the production build
verify the production-disabled condition. The temporary production and isolated
meeting-test servers were stopped after verification. Authentication/backend files,
normal chat transport, static/five-class model artifacts and raw datasets remain
unchanged; existing unrelated uncommitted work was retained.

## Phase 5.1 — meeting engine ownership and demo parity (2026-11-29)

This section supersedes the Phase 5 startup/default and separate runtime descriptions.
No model was trained, no thresholds/weights/datasets were changed, and nothing was deployed.

### What is confirmed, and what is not

The active route is still `src/app/meeting/[roomId]/page.tsx` →
`updated/MeetingPageCopy` → `updated/MeetingRoomCopy` →
`updated/ConnectedMeetingCopy`. No legacy meeting components were edited.

The exact characters reported are in `public/model/labels.json`: index **4 = উ**,
index **27 = থ**. Their active recognition source is
`BrowserSignSession` → `StaticAlphabetEngine` → `PredictionStabilizer` →
`useSignComposer` → `RecognizedDraft` → the static draft UI. That path does **not**
automatically publish; its manual Send uses the existing caption transport.
The validated private Geometry + DTW model contains neither character and cannot
produce them as a valid phrase-model match.

Phase 5 used `useState("static")` unconditionally. Even an explicitly flagged
experimental server initially assigned the hand button to static recognition.
Without the development flag, the phrase selector/import controls were entirely
hidden and the same button still started static recognition. This is a confirmed
configuration/ownership trap, not a phrase classifier producing alphabet labels.
The preserved static path was exercised in the real meeting browser regression;
only explicitly selecting static starts its model loader.

**Historical-session limit:** no screenshot, browser trace or selected-mode/model
state from the user's failing physical session was available. A clarification was
requested, but this work does not assume an answer. We cannot prove whether that
session had the flag disabled, remained on the default static mode, showed an old
static draft/shared caption, or displayed another participant's manual static caption.
The old code already gated static camera usability with `!automatic`; inspection
and tests did **not** reproduce static recognition running while phrase mode was
correctly selected. It would be incorrect to claim simultaneous engines were the
confirmed historical cause. Independent enable booleans and the absence of an
explicit shared session owner were weaknesses, now removed from the active meeting.

### Implementation

An explicitly enabled local experimental server now starts with **phrase mode
selected and recognition OFF**. Missing/invalid model state visibly blocks the hand
button; there is no static fallback. Normal production/flag-off behavior remains
static, with a development-only notice explaining when the phrase experiment is
unavailable. The six-phrase mode is still local-development-only and default disabled
at the deployment level.

`ConnectedMeetingCopy` owns a single selected mode and a single enabled state.
`RecognitionSessionOwner` grants one inference lease. Changing mode or disabling
recognition invalidates the old callbacks synchronously, stops/detaches its session,
and queues release/draining before the next engine starts. Rapid switches cancel
queued starts. Static `BrowserSignSession.whenStopped()` waits for its startup and
in-flight detector/model operations while retaining its existing model cache.
The existing session generation guard also rejects stale static results. The phrase
hook has a cancellation guard and releases only its borrowed video/detector resources.
Neither recognition path stops, mutes, clones or reacquires the meeting camera.
Mode switching is now allowed while recognition is active and leaves recognition OFF
until the user presses the hand button again.

Static drafts remain private/manual and are not used by the automatic phrase runtime.
Shared caption history is retained, including legitimate previously sent static
captions; it is not rewritten or filtered. Received/manual static captions and typed
messages are deliberately outside the new automatic-output safeguard.

`ContinuousPhrasePipeline`, `recognizePhraseSequence` and `templateEngine` are now
used by **both** the demo and actual meeting runtime. They share the same segmenter,
coverage/activity checks, temporal preprocessing, geometry representation and DTW
prediction. The meeting default is restored to the demo's **550 ms** quiet evidence.
450 ms remains an explicit comparison option. This rollback aligns policies; it is
not a claim that 450 ms caused the historical character output or was proven worse
in physical use.

At the automatic accepted-event boundary, `isSupportedPhraseMatch` requires an
accepted model result, an integer class 0–5, its exact class-index Bangla phrase,
and finite evidence/distance/margin. Unknown class 6, rejected results, alphabet
characters, mismatched class/text and malformed numeric results cannot publish.
The check validates generated output; it neither selects a label nor changes model
radii, ambiguity margin, weights or inference features.

### Detailed pipeline comparison

| Area | Demo before this fix | Meeting in Phase 5 | Phase 5.1 |
| --- | --- | --- | --- |
| Loader/version | Browser File API; template model validation; original evaluated TFJS comparison also supported | Browser File API; expected geometry DTW version check; tab cache | Same private model/version; cache now also validates the complete template contract; demo comparison retained |
| Engine | `local-engine.templateEngine` called geometry features + DTW | Runtime separately called the same geometry/DTW functions | Both use `template-engine.ts`; meeting imports no evaluated/static engine for phrase inference |
| Mode/button | Explicit experimental demo/controlled/continuous selectors | Hand button defaulted to static; two independent enabled states; phrase selector hidden if gate off | Central mode/enabled state and exclusive owner; flagged local meeting defaults to phrase OFF; missing model cannot start static |
| Camera ownership | Research tracker requests webcam or opens a local clip | Borrowed local LiveKit track on offscreen video | Ownership difference retained; no second stream or remote-track processing |
| Resolution/aspect | Webcam requests ideal 640×480; actual intrinsic dimensions; contained preview/overlay | Inherits existing LiveKit camera settings, which can differ | No renegotiation; diagnostic reports actual track dimensions; normalized geometry unchanged |
| Preview/input mirror | CSS mirrors preview and landmarks together; detector input unmirrored | Existing local participant preview; offscreen input unmirrored | Unchanged; no coordinate reflection introduced |
| MediaPipe | Pinned 0.4.1675469240, selfieMode false, two hands, complexity 1, detection/tracking 0.7/0.7 | Same shared research tracker | Identical |
| Hand acceptance/slots | Confidence ≥0.8; highest confidence per slot; MediaPipe Right → slot 0, Left → slot 1 | Same `phraseFrame` function | Identical training-compatible assignment, no hand swapping |
| Coordinates | Raw normalized xyz; shared coordinate preprocessing and geometry normalization | Same | Same float32 `[32,143]` geometry features, masks, palm scale, trajectory and resampling; original `[32,128]` validation contract retained |
| Timestamps | performance.now for webcam; media time for local files | performance.now for live track | Unchanged; parity fixtures supply identical capture timestamps |
| Scheduling/FPS | Shared serialized tracker, target 15 FPS | Same loop while LiveKit also uses CPU/GPU/network | Target identical; effective physical FPS is device/load dependent and is displayed, not assumed equal |
| Segment start | Motion >0.65, onset 120 ms, pre-roll 350 ms | Same | One shared implementation |
| Segment end | 550 ms with hands, 300 ms without; trim to last motion +200 ms | Default 450 ms with hands | Both default 550; comparison 450 remains optional |
| Duration/activity | Minimum 850 ms capture duration, ≥4 active frames, ≥8 frames; overlong >8 s/>160 frames rejected | Same segmenter | Identical; camera gaps >350 ms reset and quiet rearm requires 250 ms |
| Sequence quality | ≥8 frames, ≥60% hand coverage, ≥400 ms trimmed span, mean motion ≥0.05 | Only explicit 60% coverage check plus segmenter/preprocessor constraints | Both use the demo's exact quality checks |
| Rejection | Class radii and relative ambiguity margin 0.06; class 6 rejected | Same prediction decision | Unchanged, plus output-contract validation before automatic publication |
| Dedup/repeats | Unique segment IDs; bounded local seen set; repeat after fresh movement | Segment completion → UUID; existing transport dedup; five captions/10 s; one pending send | Inference shared; meeting transport/rate limit remains the necessary output difference |
| Accepted handling | Append local test text and optional scoring; expected labels never enter prediction | Publish accepted text reliably with local echo | Same inference result; demo local output, meeting authenticated caption transport |
| Lifecycle | Stops recognition-owned webcam/file on stop/unmount | Detaches borrowed video and closes detector | Meeting session owner drains before cross-mode start; shared track remains meeting-owned |

The minimal development-only diagnostics show selected mode, leased active engine,
static phase/running state, experimental detector starting/running/error/stopped state,
loaded version/readiness, camera track dimensions/readiness, hands/handedness/FPS,
segmentation, current/last frame counts and durations, top phrase/evidence/reason,
last accepted phrase and publication status. They contain no raw landmark arrays.

### Verification and actual evidence

* A pre-rebuild check against the existing Phase 5 production build passed seven of
  eight browser cases. The real-video diagnostic produced a rejected sequence
  (16 frames, 75% coverage, 3.2 source FPS, 4.68 s at slowed playback); the existing
  test then timed out waiting for a prediction element that correctly did not exist.
  Its diagnostic logger now checks element existence instead of waiting until the
  whole test timeout. No expected-label correctness assertion was added or relaxed.
  This headless clip result does not reproduce the user's physical webcam accuracy.
* `tests/phrase-meeting-parity.test.mjs` imports the actual private model with the
  demo loader and runs all **109 training recordings**, with artificial prefix/end
  holds, through both the demo pipeline and actual `MeetingPhraseRuntime.frame`.
  Under 550 and 450 ms settings: **217 completed events**, **211 accepted / 6 rejected**;
  identical segment frames/timestamps, geometry values, labels, distances, evidence,
  margins, errors and decisions (timing measurements excluded). One of the 218 runs
  generates no event in both pipelines. No accepted caption was injected. Every sent
  string belongs to the six-phrase vocabulary. This is in-sample software parity,
  not independent accuracy. It also explicitly rejects উ, থ, unknown, mismatched
  labels and nonfinite numeric output at the automatic boundary.
* `tests/recognition-owner.test.mjs` verifies callback invalidation, waiting for a
  pending old operation, non-overlap, rapid switches, queued-start cancellation and
  stale-cleanup isolation.
* Actual Chromium numeric parity on eight recorded training sequences: **8/8**, feature
  error **0**, distance error **0**, same label/acceptance. Observed DTW times
  **8.5–15.2 ms**. Existing feature/model artifacts were not overwritten; result is
  `dataset/exports/phrase-v5.1/integration-fix-v1/browser-parity.private.json`.
* `npm run test:meeting-phrases`: actual isolated two-user LiveKit meeting passed,
  including flagged startup in phrase mode, missing and invalid model blocking with
  **zero static model requests before explicitly choosing static**, real static model
  initialization, static → phrase and phrase → static switching while enabled,
  cached phrase restart, **five Hello captions** through actual DTW + publication,
  sender echo/identity, unknown and incomplete rejection, deliberate repetitions,
  disabled mode, closed sidebar, camera mute/resume, receiver rejoin, sender signaling
  reconnection, continuing AV counters, no extra getUserMedia and typed-chat isolation.
  Detector outputs alone are deterministic test landmarks; recognition and LiveKit
  transport are real. Three publication-to-DOM samples were 106/107/108 ms, not
  physical sign-completion latency. Static characters were not automatically sent.
* Full `node --experimental-strip-types --test tests/*.test.mjs`: **148/149 pass**.
  The sole failure remains the unrelated `foundation.test.mjs` auth fallback
  expectation `/dashboard` versus current `/`. Authentication was not changed.
* TypeScript, targeted ESLint and production build passed. No dependencies added.
* All **38** files in the preserved Phase 3 inventory, all **six** source JSON hashes,
  and the application-model SHA256 remain unchanged:
  `32582717f1b59e26632a6aa4f45a348a1691b54a0100ca56882813824c0b15f3`.
  Actual model version is `phrase-v4-geometry-dtw-full109-v1`, seven labels including
  unknown, 109 templates and `[32,143]` geometry representation. The original static
  model, five-class phrase model, backend/authentication and unrelated user edits
  (including JoinRequestPanelCopy) were preserved.

### Files changed specifically in Phase 5.1

New files:

* `src/@modules/sign-recognition/session-owner.ts`
* `src/@modules/phrase-recognition/experimental/continuous.ts`
* `src/@modules/phrase-recognition/experimental/template-engine.ts`
* `tests/recognition-owner.test.mjs`
* `tests/phrase-meeting-parity.test.mjs`

Modified files:

* `src/@modules/meeting/components/updated/ConnectedMeetingCopy.tsx`
* `src/@modules/sign-recognition/useSignComposer.ts`
* `src/@modules/sign-recognition/browser-session.ts`
* `src/@modules/phrase-recognition/experimental/useMeetingPhrases.ts`
* `src/@modules/phrase-recognition/experimental/meeting-runtime.ts`
* `src/@modules/phrase-recognition/experimental/local-engine.ts`
* `src/@modules/phrase-recognition/experimental/segmenter.ts` (duration accessor only)
* `src/@modules/phrase-recognition/components/ExperimentalPhraseDemo.tsx`
* `e2e/meeting-phrase.spec.ts`
* `e2e/phrase-demo.spec.ts` (diagnostic timeout fix)
* `PHRASE-TRAINING-V3.md`

### Physical webcam retest

Start the existing backend as before, then from the frontend directory run
`npm run dev:meeting-phrases`. Use **http://localhost:3000/dashboard**, create/join a
meeting, open **Sign Message** and verify **Experimental automatic phrases** is selected.
The initial missing-model message and disabled hand button are intentional. Import
`dataset/exports/phrase-v4/experiment-v1/application-model.private.json`, verify the
version and initialization **ready** in **Active recognition diagnostics**, keep
**550 ms demo default**, then press the hand button. Diagnostics should show active
engine **phrase**, experimental recognizer **running**, static recognizer **stopped**.

Join another participant in incognito and accept the join request as host. Only the
sender imports the model. Perform a complete sign and pause; new accepted phrases
appear in Sign Message on both sides. Close the sidebar or use Message to confirm
recognition continues. Changing the mode stops recognition; press the hand button
to start the newly selected mode. Select static explicitly for alphabet composition
and manual Send. Normal production builds and flag-off servers retain static mode.

No physical webcam signing was performed by the agent. Remaining limitations include
unproven historical mode state, retained old/manual shared-caption history, actual
camera/FPS differences under meeting load, unknown gesture coverage, Good Afternoon
confusion, natural internal-pause segmentation, and unmeasured physical end-to-end
latency. The software parity results do not certify live recognition accuracy. If a
new caption is still an individual character, record its sender, selected mode,
loaded version, active engine and publication status from the new diagnostics;
that would distinguish another sender/history from a new local phrase-runtime event.

Final rebuilt production browser regression:
`PHRASE_LOCAL_ASSETS=1 COLLECTION_CAMERA=1 PHRASE_VIDEO=1 npx playwright test --config playwright.phrase.config.ts`
passed **8/8**. The actual MediaPipe experimental clip run produced 31 frames,
87% hand coverage, 6.1 source FPS, 4.89 seconds at slowed playback and **Rejected —
Ambiguous between phrases**. The test verifies real execution, not correct recognition.
The optional normal API session check logged connection refusal while the isolated
page tests ran without the ordinary backend; all tested page assertions passed.
Aggregate verification is stored privately in
`dataset/exports/phrase-v5.1/integration-fix-v1/verification.private.json`.

The final temporary production server returned `/phrase-demo` **200** and both
`/dataset/exports/phrase-v4/experiment-v1/application-model.private.json` and
`/application-model.private.json` **404**. The private artifact and verification
outputs remain ignored by Git. The temporary verification servers were stopped.

## Phase 6 — seamless local Sign Language Mode and production boundary (2026-11-29)

The owner reports successful physical-webcam use of all six supported phrases in
actual multi-participant meetings, remote text delivery, both participants signing,
sidebar-independent operation, stopping with the hand button, leave/rejoin, normal
chat and AV without noticeable lag. Idle/unsupported gestures did not caption in
those informal tests. These are **owner-reported functional observations**, not a
measured accuracy study. Physical intentional-repeat testing remains unconfirmed.
This system recognizes six predefined Bangla phrases; it is not unrestricted Bangla
Sign Language translation.

### Privacy assessment and permitted scope

The actual source artifact was found and SHA-256 verified at
`dataset/exports/phrase-v4/experiment-v1/application-model.private.json`:

* Version: `phrase-v4-geometry-dtw-full109-v1`; size **6,230,673 bytes**.
* Source SHA256: `32582717f1b59e26632a6aa4f45a348a1691b54a0100ca56882813824c0b15f3`.
* Top-level fields: kind, version, representation, method, vocabularyVersion,
  labels, templates, radii, margin, deployable and evaluation.
* Each of 109 templates has a recording **UUID**, numeric label and `[32,143]`
  values. UUIDs link back to private source records containing pseudonymous
  participant/session IDs. The inference artifact itself has no participantId,
  sessionId, source paths, raw frame timestamps, camera images or raw frame array.
* Values retain participant-derived normalized hand geometry, wrist trajectories,
  relative-hand information, temporal displacement and presence masks. These are
  sensitive derived landmark templates, not anonymous merely because names or UUIDs
  are removed. Research evaluation text and UUIDs are unnecessary for live inference.
* Source recordings carry consent timestamps and `phrase-pilot-consent-v1`, while
  collection UI states: “I confirm participant consent to local landmark collection
  under the phrase pilot protocol.” It also says no recordings/landmarks are uploaded
  and real consent records should be kept separately. No grant to distribute these
  landmark templates to application clients was established in the workspace.
  Functional owner testing and previous training approvals do not establish that grant.

A minimized **private, local-only serialization**, not a new trained model, is saved at
`dataset/exports/phrase-v6/local-only-v1/inference.private.json`. It replaces recording
UUIDs with opaque sequential inference keys and replaces research evaluation text
with a generic private-inference description. All numeric templates, order, class
labels, radii, margin, representation and model version are unchanged. Full template
arrays compare exactly, and all 109 feature-query predictions/scores/distances and
rejection decisions match the source. Inference uses no UUID exclusion; research
leave-one-out code continues using the original unmodified artifact.

Minimized size: **6,227,121 bytes**; SHA256:
`5703440e3d76f21fe27c945928b489e36ed9f8b402d192b126f82f8feaaef46f`.
This small metadata reduction does **not** anonymize the templates or authorize
public distribution. The original `deployable: false` contract remains intact.

**Production distribution remains blocked**, including an authenticated download.
Any browser receiving this client model can extract it, and downloaded templates
cannot later be recalled by disabling an endpoint. No private data was placed in
public assets, Git, external storage, a CDN or production hosting. New derived
artifacts/verification outputs remain in ignored private directories.

### Automatic loading implementation

The normal frontend `npm run dev` now uses `scripts/dev.mjs`, which loads the same
Next environment configuration. With **explicit** `PHRASE_LOCAL_MODEL_LOADING=1`,
it binds Next to localhost and marks that loopback binding internally. Non-loopback
hostname options are rejected. It also enables the existing browser meeting flag
and the local pinned-asset configuration. Without that opt-in, it does not unlock
private loading. Actual `.env.local` and backend/authentication configuration were
not changed. `dev:meeting-phrases` remains a convenience alias for this local mode.

The narrow frontend development routes are:

* `/api/local-recognition-model?manifest=1`: pinned, versioned model contract.
* `/api/local-recognition-model?version=phrase-v4-geometry-dtw-full109-v1`:
  the exact minimized inference payload, generated in memory from the verified source.
* `/api/local-recognition-assets/0.4.1675469240/<allowlisted-file>`: the installed,
  public MediaPipe WASM/model/graph assets, with an installed-version check.

Model and asset routes require development NODE_ENV, explicit local opt-in, the
loopback-runner marker, a loopback Host matching the request URL, and no foreign
Origin or cross-site/same-site fetch context. They do not change authentication.
They are for a trusted local workstation, not remote/proxied deployment. Production
returns **404 regardless of these environment flags**. This is deliberately a hard
release boundary, not a distribution permission represented by an environment variable.
The private model uses `private, no-store` and same-origin resource policy; only public
pinned MediaPipe assets use browser caching. No arbitrary filesystem paths are accepted.

The source hash is checked before minimization; the minimized hash is also pinned.
Successful server preparation is shared in memory and failed preparation can retry.
The browser loader validates the manifest/version/vocabulary/geometry contract,
SHA256, complete schema and 109-template compatibility before installing a model.
It has idle/loading/ready/unavailable/error states, a 15-second request timeout,
retry and one shared in-flight load per browser tab. A valid model is reused across
meeting navigation, recognition toggles and camera/reconnection sessions. A full
page reload downloads it again; there is no persistent private-template browser store.

Preparation is **lazy at the participant's first hand-button request**: ordinary
users do not choose a model or import a file. This avoids downloading participant
templates for people who only receive captions. Receivers made zero model requests
in the actual two-participant test. Turning the hand button off while a load is in
progress does not start inference when it finishes. Missing/failed models never
fall back to static recognition. Retry resumes preparation without changing engines.

Manual private import remains under **Research controls**, with exact approved
source/minimized hash validation. Technical diagnostics, static/phrase selector and
450/550 ms comparison settings are also collapsed there. The ordinary Sign Message
view shows six-phrase support and a minimal preparation/listening/error status.
The hand button and existing meeting design are retained. Static alphabet composition
is still selectable; its manual Send is unchanged. Normal typed Message functionality,
caption transport, authentication and backend application code are unchanged.

### Startup investigation and safe changes

The previous `camera.start()` readiness message covered detector initialization,
but not necessarily the first `send`, which can lazily load/prepare the graph and
execute the first inference. Phase 6 separately records video readiness, detector
module creation, initialize, first send and first detector-result timing. The UI
now waits for that first result before reporting Listening. A first accepted-hand
metric is separate: an empty result is processing-ready, not a usable hand detection.
No detector frames are sent before Sign Language Mode is enabled, and the existing
local LiveKit track is attached rather than opening another stream.

Only the meeting's automatic local mode uses the local pinned vendor assets.
Research collection, phrase-demo and manual development fallback retain their
original asset configuration. Cached JS imports and cached public vendor responses
reduce repeat downloads; there is no detector pool retaining old tracking state.
The working 550 ms policy, feature transformations and rejection thresholds are unchanged.

Actual Chromium/MediaPipe in the meeting, synthetic no-hand camera, local vendor
assets, **two cold-browser/warm-browser pairs** (server model cache already warm):

| Measurement | Run 1 cold | Run 1 warm | Run 2 cold | Run 2 warm |
| --- | ---: | ---: | ---: | ---: |
| Model fetch, including manifest | 129.3 ms | cached | 116.6 ms | cached |
| Model SHA256 integrity check | 19.5 ms | cached | 31.0 ms | cached |
| Model JSON/schema/preparation | 40.9 ms | cached | 70.9 ms | cached |
| Total model preparation | 189.8 ms | cached | 218.7 ms | cached |
| Video ready | 15.9 ms | 60.1 ms | 31.2 ms | 43.1 ms |
| Detector module creation | 12.7 ms | 0.4 ms | 53.1 ms | 0.2 ms |
| Detector initialize | 1223.2 ms | 124.7 ms | 1110.0 ms | 225.6 ms |
| First graph send | 2164.8 ms | 2194.7 ms | 4522.9 ms | 3466.7 ms |
| Tracker start → first result | 3425.6 ms | 2388.3 ms | 5719.6 ms | 3754.5 ms |

These are individual development/headless observations, with other verification
work occurring on the same machine, not controlled physical-camera latency estimates
or a p95 study. Warm runs made no model requests, and additional vendor data/WASM
resource entries had **zero transferred bytes**, confirming browser cache use.
Warm model timing shown in diagnostics is the retained first-load record, not a
second measurement. No accepted hands were present, so first accepted-hand latency
is **unavailable**, not zero. Detailed resource durations/bytes are preserved privately
in `startup-first-run.private.json` and `startup-final-run.private.json` under the new
Phase 6 output directory.

The observed large post-initialize cost is the **first graph send**. This includes
lazy graph preparation and first execution; these measurements do not isolate every
internal WASM/GPU operation. Local assets remove the external CDN dependency for this
mode. No trace exists for the owner's approximately 21-second physical session, so
its exact cause and the physical speedup cannot be established from these different
headless observations. Sign-completion-to-local/remote latency is likewise not
physically measured here. Actual LiveKit publication-timestamp-to-remote-DOM samples
were **91, 86, 94, 139 and 83 ms**; they exclude segmentation, use one machine's clock
and deterministic recorded input, and do not establish a robust p95.

### Repeated signs, parity and regression evidence

`npm run test:meeting-phrases` passed **2/2** tests. The first uses deterministic
real training landmarks only at the detector boundary; actual segmentation,
Geometry + DTW, owner lifecycle, React state and reliable LiveKit transport execute.
No accepted captions are injected. It verifies automatic loading with one injected
503 followed by Retry, no model file selection, cached restart, static/phrase mode
exclusivity, **Hello → Hello**, a consecutive **I Am Fine**, unknown/incomplete/idle
and overlong-movement rejection, closed sidebar, camera mute/resume, receiver rejoin,
sender signaling reconnection, continued AV counters and unchanged typed chat.
Seven actual accepted events delivered as captions; receivers downloaded no model.
The second uses **actual MediaPipe**, not the deterministic detector, for the startup
measurements above. Its camera has no hands, so it is not a sign-accuracy test.

The first combined run missed a later caption after the prolonged-movement scenario.
The test had not explicitly synchronized to the segmenter's fresh waiting state;
the final run waits for that quiet boundary before the next sign and passed without
changing recognition code or thresholds. This preserves evidence of the failed run
rather than claiming every attempt succeeded.

`tests/phrase-repeated-signs.test.mjs` separately feeds actual training recordings
through DTW and the real caption serialization/validation/deduplication classes,
using in-memory delivery: holding an accepted final pose for another 80 frames
produces only one caption; performing Hello again produces a distinct UUID/caption;
a different following phrase works; idle/unsupported/incomplete/overlong streams
add no captions. This is replay/protocol verification, not a real network or physical
signing accuracy result. Intentional repeated signing still needs owner webcam testing.

* Full Node suite: **154/155 pass, zero skips**. Sole failure is the pre-existing
  unrelated auth fallback assertion (`/dashboard` expected, unchanged app returns `/`).
* Automatic-loader tests cover concurrent dedup/cache, 404 unavailable, network and
  503 failure/retry, changed payload integrity, incompatible manifest, manual fallback
  and production/loopback/origin policy. Private-artifact cases skip only when the
  private local source is absent; it was present and no cases skipped in this run.
* Minimized payload matches all 109 template arrays and feature-query decisions.
  Existing raw demo/meeting pipeline parity still passes: 109 training recordings,
  both quiet policies, **217 completed events with identical features/decisions**.
* Actual Chromium reference parity: **8/8**, feature error **0**, distance error **0**.
  Per-window DTW times **12.5–31.1 ms** during concurrent verification; not a dedicated
  performance benchmark. New private result: `browser-parity.private.json`.
* Production phrase/research browser regressions: **8/8**. Real experimental clip
  diagnostic: 25 frames, 84% hand coverage, 5.1 source FPS, 4.67 s at slowed playback,
  **rejected as ambiguous**. Tests verify execution/lifecycle, not correct video labeling.
  Optional session checks logged connection refusal with the ordinary API absent
  during isolated page tests; all tested assertions passed.
* TypeScript, targeted ESLint and production build pass. No dependencies added.
* All 38 preserved Phase 3 files and all six source JSON hashes remain unchanged.
  Static model, original five-class phrase model and previous experiments are retained.


### Final production boundary verification

The final production build succeeds. With both `PHRASE_LOCAL_MODEL_LOADING=1`
and `PHRASE_LOOPBACK_BOUND=1` deliberately set on `next start`, HTTP verification
returned 200 for `/phrase-demo`, and **404** for the model manifest, model body,
local vendor endpoint, direct dataset artifact URL and root private-model URL.
All **18 final build trace manifests** contain zero dataset/private-JSON entries.
Next file tracing explicitly excludes datasets and private JSON, preventing the
fixed source read from silently copying the private artifact into deployment output.
The installed MediaPipe package version must also match the pinned asset version.
The temporary verification production server was stopped after checks.

### Exact files changed for Phase 6

Paths below are relative to `online-meeting-platform/`. Earlier phase changes and
user edits already present in the workspace were preserved; the full Git diff also
contains those older changes. Phase 6 itself creates:

* `scripts/dev.mjs`: normal-startup opt-in and enforced localhost binding.
* `src/@modules/phrase-recognition/experimental/approved-model-contract.ts`:
  immutable source/payload/version/shape compatibility pins.
* `src/@modules/phrase-recognition/experimental/automatic-model.ts`:
  shared lazy loader, integrity/schema checks, cache, retry and import fallback.
* `src/@modules/phrase-recognition/server/local-distribution.ts`:
  local-only policy, source verification and inference metadata minimization.
* `src/app/api/local-recognition-model/route.ts`: guarded manifest/model endpoint.
* `src/app/api/local-recognition-assets/[...asset]/route.ts`: guarded pinned public
  vendor assets and version check.
* `tests/automatic-phrase-model.test.mjs`: loading/privacy/parity/failure tests.
* `tests/phrase-repeated-signs.test.mjs`: held/repeated/unsupported actual pipeline
  and serialized caption transport regression.

Phase 6 modifies:

* `package.json`: normal development runner and existing local convenience alias.
* `.env.example`: documented optional local opt-in; no actual environment-file edits.
* `next.config.ts`: private dataset/artifact tracing exclusions.
* `src/@modules/research/hand-tracker.ts`: optional asset root and startup timing
  callback; existing detector settings, processing and camera ownership retained.
* `src/@modules/phrase-recognition/camera.ts`: forwards optional startup instrumentation.
* `src/@modules/phrase-recognition/experimental/meeting-runtime.ts`: shares model
  version pin with the loader; recognition behavior unchanged.
* `src/@modules/phrase-recognition/experimental/useMeetingPhrases.ts`: automatic
  preparation, retry, readiness and optional timing diagnostics.
* `src/@modules/meeting/components/updated/ConnectedMeetingCopy.tsx`: existing hand
  control triggers preparation, minimal status and collapsed research controls.
* `playwright.meeting-phrase.config.ts`: tests normal startup with explicit local opt-in.
* `e2e/meeting-phrase.spec.ts`: automatic load/retry/cache, repeated/rejected inputs,
  actual two-participant transport, lifecycle and real detector startup measurements.
* `PHRASE-TRAINING-V3.md`: this report.

New ignored private outputs are under `dataset/exports/phrase-v6/local-only-v1/`:
`inference.private.json`, `startup-first-run.private.json`,
`startup-final-run.private.json`, `browser-parity.private.json`, and
`verification.private.json`. They are local artifacts, not public build assets.
No backend source, authentication, Message tab, model parameters or dataset contents
were changed during Phase 6. Existing user edits, including the join-request UI,
were retained.

### Local workflow and physical retesting

1. Start the existing backend normally using its existing MongoDB/LiveKit and
   authentication configuration. No new backend service is required.
2. In the frontend directory, run
   `PHRASE_LOCAL_MODEL_LOADING=1 npm run dev -- --port 3000`.
   Alternatively, explicitly set `PHRASE_LOCAL_MODEL_LOADING=1` in your own local
   environment and use normal `npm run dev`. The retained
   `npm run dev:meeting-phrases` convenience command does the same on port 3000.
   The opt-in was not silently added to your environment files.
3. Open `http://localhost:3000/dashboard`, sign in and create/join a meeting normally.
   A second local browser profile can join the same meeting. Receiver-only participants
   need no private file or model loading. Local private mode is deliberately not a
   LAN/tunnel sharing configuration.
4. Click the existing hand button. The model prepares automatically; wait for
   Listening, then perform one of the six supported phrases. Open the existing
   Sign Message tab to see captions. If loading fails, use Retry. No file selection
   or experimental selector is needed for ordinary local phrase use.
5. Test Hello, release/rest naturally, then Hello again. Check two captions with
   distinct events on both sides. Try a different following phrase, a prolonged
   held pose, idle movements, incomplete and unsupported signs. Check that a single
   held sign does not repeatedly caption. The default quiet policy stays 550 ms.
6. Close the sidebar while signing, switch the hand button off/on, mute/resume the
   camera, leave/rejoin, and check ordinary Message chat/audio/video. Signers should
   enable their camera. Record actual first-hand and caption timings from Research
   controls if investigating startup on physical hardware.

Physical intentional-repeat behavior and first-usable-hand/sign-completion latency
still require owner testing. The automated replay tests do not close those gaps.
A real local clip was rejected as ambiguous, so passing infrastructure tests must
not be treated as universal six-phrase accuracy or reliable rejection for all users.
Independent unknown coverage and held-out signer generalization remain limited.

### Production options, requirements and rollback

**Option A — approved client delivery:** obtain and document an appropriate consent
basis explicitly covering distribution of these participant-derived, extractable
landmark templates to application clients. Then obtain explicit owner approval for
the exact minimized artifact/version/hash and delivery scope. A separately reviewed
release would need a production-serving policy, authenticated/access-controlled
fetch where applicable, retained integrity/schema checks, staging tests and a rollout
switch. Authentication alone does not make downloaded templates private from users.
No production-unlock code or upload is performed in this phase.

**Option B — server-side inference:** keep templates on a controlled server and design
an independently approved inference service. This changes camera-landmark processing,
network latency, privacy obligations and infrastructure; it is not implemented here
and should not be substituted silently for this browser architecture.

**Option C — remain local:** retain the present explicit localhost-only research
workflow without client distribution to public application users.

Before crossing the distribution boundary, provide the participant consent basis
and explicit approval for the chosen option. Phase 6 section 4 explicitly requires
this check. No retraining, model collection, deployment or public release occurred.

Rollback: stop recognition with the hand button, stop the local dev server, remove
`PHRASE_LOCAL_MODEL_LOADING` and any manually configured experimental/local-asset
browser flags, then restart normally. Existing production/default static mode remains
available. Refresh or close previously loaded tabs to discard their in-memory model.
Stopping downloads cannot recall an artifact someone already saved. No migration,
backend change, data rewrite or model replacement needs reversal.


## Phase 6.2 — meeting reliability and conservative recognition stabilization (2026-11-30)

### Scope, baseline and decisions

The owner now confirms physical automatic loading, repeated intentional signs,
remote captions, receiver-only operation, leave/rejoin recognition, typed chat and
AV without noticeable lag. These observations supersede Phase 6's unconfirmed
physical repeat status; they are not an accuracy study. Owner-reported intermittent
rejection, Good Afternoon failures and How Are You → I Am Fine confusion motivated
this investigation. The agent performed automated browser/media/replay/API tests,
not physical webcam signing.

Before editing, both Git statuses and complete source copies/hashes were saved under
`/tmp/lets-talk-phase62-baseline/`. Frontend baseline HEAD was
`746236de999bacb2cca3b51cfc79d8baf92a0014`; backend HEAD was
`d58c3259c722eee37fea829ce9aec659e9019394`. There were already extensive uncommitted
frontend changes and a modified backend `meeting.routesCopy.ts`. These, including
owner layout/invitation/join-request edits, were preserved. Do not use a reset to HEAD
as a rollback; that would discard pre-existing work.

Active frontend remains `meeting/[roomId]` → `MeetingPageCopy` → `MeetingRoomCopy` →
`ConnectedMeetingCopy`, `ParticipantGridCopy`/`ParticipantTileCopy`, existing controls
and `MeetingSidebarCopy`. The copied Express server entry is
`src/updated/serverCopy.ts` → `AppCopy.ts` → `meetingRoutesCopy`. Existing Passport,
Google/session auth, CSRF/origin middleware, MongoDB, waiting-room SSE, LiveKit tokens
and meeting operation leases remain in use. No legacy UI was substituted.

Decisions made within the task's authorization: retain the working model/matcher;
use existing MongoDB as canonical conversation storage and LiveKit as immediate sync
notification; retain history for the active meeting and schedule TTL cleanup on end;
use the existing signed server session for guest admission recovery; require the
normal Join action on restored approval to preserve explicit media choice; keep a
500-event browser view with 100-event pages; stop sign mode on reconnect/device
replacement and require explicit reactivation. No new packages or services were added.

### Reported issues, verified causes and status

| Issue | Verified cause / finding | Result |
| --- | --- | --- |
| Intermittent supported-sign rejection | Training-derived nearest-template gates, sparse/signing-dependent coverage and continuous boundary changes; no physical failure trace proves one cause for every attempt | **Partially Fixed**: diagnostics and friendly recovery fixed; model reliability remains limited |
| Good Afternoon unreliable | 14 templates, only two signers; within-class variability and class overlap, plus presence changes and continuous-boundary sensitivity | **Partially Fixed**: quantified; no defensible candidate promoted |
| How Are You becomes I Am Fine | Reproduced in grouped development with unchanged geometry/DTW; directional class overlap exists before meeting transport | **Partially Fixed**: identified, not hidden by forced labels |
| Technical radius rejection shown to users | Runtime sent the exact diagnostic string to ordinary status | **Fixed**: friendly retry text, exact reason retained in Research controls; Listening resumes automatically |
| Message/Sign Message lost after rejoin | Separate React state / reliable packets only, no durable event store | **Fixed**: canonical meeting-scoped Mongo history and reconciliation |
| Host approval requested again | Client cleared admission/proof on successful join, and accepted-request lookup incorrectly required pending timeout to remain valid | **Fixed**: accepted admission lasts for active meeting; secure session/proof recovery |
| Reversed preview | Active in-meeting tile had no explicit mirror; **PreJoinCopy** applied `-scale-x-100` | **Fixed**: pre-join flip removed; explicit unmirrored local tile; remote/input preserved |
| Normal npm run dev lacks phrases | Runner required an explicit opt-in; absent flag left browser phrase gate and download gate off | **Fixed**: protected localhost development default with explicit opt-out |
| Green hand after camera off | Independent enabled state outlived camera usability and resumed after mute/reconnect | **Fixed**: captured-camera activation, synchronous event cancellation, no automatic resume |

Model reliability is not claimed solved, and this project is not declared production-ready.
Public model consent/distribution approval remains unresolved and no deployment occurred.

### Recognition investigation and candidate comparison

The verified baseline is still `phrase-v4-geometry-dtw-full109-v1`, SHA256
`32582717f1b59e26632a6aa4f45a348a1691b54a0100ca56882813824c0b15f3`.
The frozen Phase 3 prepared/run artifacts and six raw source JSON files are preserved:
**44 file hashes checked unchanged**. No weights/templates/class mappings, radii,
margin, feature transformations, handedness assignments or segmentation thresholds
were modified. The working 550 ms quiet policy remains default. The independent
static model and original `[32,128]` five-class model are unchanged. Geometry inference
continues using its separate `[32,143]` contract after strict raw/preprocessing checks.

`research/phrase-experimental/phase62-diagnostics.mts` declares the comparison before
computing results and writes only a new ignored private directory:
`dataset/exports/phrase-v6.2/stabilization-v1/`. It measures pairwise same/between-class
DTW, per-class nearest distances, frame/span/coverage/presence changes, continuous
segment outputs and matching latency. It compares the nearest-template baseline with
**top2-mean-dtw-candidate-v1**, a research-only mean of the two nearest templates per
class. Fold gates are calibrated entirely from that fold's training recordings:
same-class leave-one-recording-out aggregation, 95th percentile ×1.25, floor .005,
unchanged .06 ambiguity margin. Neither query labels nor previous captions enter
prediction. Expected-label UI selection remains outside inference.

Both participant-held-out and participant/session-held-out folds are **exploratory
development evaluations**. P003 has previously been observed; these are not new
independent test results. The full-data model includes all 109 recordings. LOO/replay
and self-template matches cannot establish independent live recognition accuracy.
Only three unknown recordings from one signer exist; some folds have zero unknown
training coverage. Unknown results below do not certify unknown rejection generally.

| Exploratory protocol / method | Correct supported captions /106 | Wrong accepted /106 | Rejected supported /106 | Unknown accepted /3 | How Are You → I Am Fine accepted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Group by participant, baseline | 48 | 11 | 47 | 1 | 2 |
| Group by participant, top2 mean | 37 | 10 | 59 | 1 | 2 |
| Group by participant/session, baseline | 59 | 14 | 33 | 1 | 3 |
| Group by participant/session, top2 mean | 48 | 8 | 50 | 1 | 2 |

Per-class exploratory outcomes, confusion matrices, fold calibration and distances
are saved privately in `diagnostics.private.json`; the table is an aggregate, not a
new held-out accuracy claim. The candidate reduces some wrong captions while losing
11 correct supported captions under **each** grouping protocol and increasing
rejection substantially. It provides no unknown improvement. **Retain the existing
baseline as default and rollback model; do not publish/promote this candidate.**

Good Afternoon has 14 recordings from two signers, 58–60 raw frames, median span
3950 ms, minimum detected-hand coverage about 79.7%, and 106 presence-mask transitions
across its recordings. Nearest same-class distance median is .21474, p95 .50215;
its existing radius is .62769. Good Morning ↔ Afternoon pairwise distances span
.13049–.71601 (median .44725), overlapping the broad within-class spread. Participant
fold Afternoon baseline yields 5 correct, 3 wrong and 6 rejected; top2 yields 1
correct, 2 wrong and 11 rejected. Session folds baseline yields 7/6/1 versus candidate
3/3/8. A global radius increase is unsupported and could increase wrong captions.

How Are You ↔ I Am Fine pairwise distance minimum is .07189, median .35506; nearest
same-class medians are .10182 and .04802 respectively. Original full-model LOO
already gives 4 wrong accepted How Are You recordings; grouped evaluation reproduces
the specific How → Fine error. This is not caused by caption routing or the expected
selector. Hand-only wrist-relative geometry lacks body/face semantics, and relative
motion, camera angle, signing variation and missing hands can change distances.
Presence transitions are observable; the dataset does not retain independent
per-frame handedness-confidence evidence sufficient to prove every transition is a
physical handedness swap. The training-compatible slot assignment was retained.

All classes have roughly four-second controlled recordings, but live segmentation
starts from motion with 350 ms pre-roll and trims after the last motion +200 ms.
Natural internal pauses, retained idle, dropped hands and missing context can change
the resampled trajectory/own-start wrist origin. DTW already tolerates monotonic
speed variation within its band; timestamp scaling alone is not evidence of realistic
sign-speed robustness. Original code's masked geometry and unmirrored input remain
shared by meeting and `/phrase-demo`.

The same 109 recordings were also passed through 550 ms segmentation with artificial
prefix/end holds, excluding each query's own template. Both recorded-time and
15-FPS-frame replay produced the same per-record results here. Continuous outcomes
(correct/wrong) were Hello 26/0, Morning 11/1, Night 10/0, How 13/3, Fine 19/0,
Afternoon 9/2. Unknown had one accepted caption and one no-event recording. These
are **in-sample diagnostic replays**, not unknown/live accuracy. Query templates
are excluded, but their original full-model radius calibration included all 109
recordings; the replay must not be confused with the fold-separated calibration above. Compared with the
controlled LOO window (Afternoon 9 correct/1 wrong/4 rejected), boundary changes can
alter decisions; they do not explain all classification failures. No boundary trim
candidate was made default without evidence that it preserves rejection safety.

Ten sequential Node matching observations (not controlled performance benchmarks)
had baseline median 7.61 ms / range 5.65–13.90 ms and candidate median 5.86 ms / range
3.80–7.68 ms. Candidate runs followed baseline and benefit from warm-up; do not claim
a speed improvement from that ordering. No recurrent retraining or new data collection
was performed. Private raw-array/per-record outputs remain ignored, not embedded in
this document or public assets.

### Recognition status and camera lifecycle

Ordinary completed rejection now says **“Sign not recognized. Please try again.”**
The next waiting/capturing state returns to Listening, while exact technical reason,
class evidence and publication detail remain in collapsed Research controls. Rejection
never becomes a caption. The classifier and accepted-output whitelist are unchanged.

One captured local camera identity owns each activation. Camera mute/off, track end,
replacement/restart, missing track, permission/device errors, disconnect or reconnect
invalidate the shared recognition owner and clear the requested activation. Event
callbacks invalidate unfinished work synchronously. The model cache remains available.
Returning camera availability never restores activation; the hand button must be
pressed again. No second camera stream is requested, and only recognition-owned
video/detector resources are released. The borrowed LiveKit track remains owned by
LiveKit. The publication guard is checked before persistence and before the LiveKit
notification. An already accepted/saved event is history; disabling cannot retract
an event committed before the stop. Old generation callbacks cannot publish a new
inference result. Static mode uses the same owner and explicit activation boundary.

PreJoinCopy's CSS reflection was removed; local meeting VideoTrack explicitly uses
unmirrored presentation. No MediaStreamTrack transformation or hand-slot swap was
introduced. Research and phrase-demo still mirror their own preview+overlay together
while feeding unmirrored pixels to MediaPipe. Asymmetric reference verification is
reported with final browser results below.

### Conversation architecture, synchronization and retention

The active `ConnectedMeetingCopy` now uses `useMeetingConversationCopy` for both tabs.
The old independent hooks/transports remain available for compatibility; the active
hook reuses their packet validation, reliable LiveKit publication and sender checks.
There is no second broadcast channel. Stored events, not LiveKit payload attribution,
are the source of truth for displayed conversation history.

`MeetingConversationEvent` stores only meeting ID, sender-scoped UUID, canonical
sequence, message/sign kind, server-verified participant identity/name, normalized
text, server timestamp and expiry metadata. POST is strict: frames, landmarks,
probabilities, client attribution and arbitrary extra fields are rejected. Limits
match existing UI: 2000 Unicode code points for typed messages, 500 for captions.
A unique `(meetingId,participantId,eventId)` index makes retries idempotent; reused
IDs with changed kind/content return 409. The server derives the meeting from the
validated route and independently verifies admission.

`Meeting.conversationSequence` is incremented under the existing database operation
lease before a new event. Unique `(meetingId,sequence)` ordering supports incremental
pagination across API processes; it avoids relying on cross-process ObjectId ordering.
The lease also coordinates end/revoke against event writes and token issuance. No
transaction/Redis/microservice was introduced. Counter gaps after failed writes are
safe; a retry reuses the UUID, and existing events never advance the counter.

The sender saves first and merges the canonical result, then sends one existing
LiveKit packet as a sync hint. Receivers fetch canonical new events immediately on
validated hints. A five-second incremental poll and reconnect refresh recover missed
packets, including history/live-loading races. Restored history, local echo and live
hints merge by sender/event ID, ordered by server sequence. Typed and sign projections
stay separate. First load is the latest 100 events; earlier pages are available up
to a 500-event browser bound, while the API retains pageable active-meeting history.
Each request returns at most 100 events; incremental catch-up is capped to five pages
per cycle and continues on subsequent polls. Failed saves retry up to three times
with the same ID; failed typed drafts retain their ID/content for a later explicit
retry. If storage succeeds but LiveKit fails, the event remains saved and polling
recovers it; the UI exposes a synchronization notice instead of duplicating the save.

Authorization uses the existing authenticated Mongo user and accepted admission,
or a verified guest session/proof, with host access preserved. Lifecycle and
admission are rechecked for reads. Cross-meeting/denied/revoked/ended access is denied.
No ended-meeting history endpoint was added. On successful host end, accepted
admissions are revoked and new conversation rows receive `expiresAt=now` under a
TTL index. Access stops immediately; physical TTL deletion is asynchronous. A crash
between end and expiry scheduling can leave inaccessible rows until an idempotent
host-end retry; no background cleanup service was added. Meetings left active retain
history until ended. No existing unrelated records or datasets were deleted.

### Admission persistence and security

The existing JoinRequest collection/status workflow is reused. Pending requests keep
their 30-minute timeout; **accepted** admission no longer expires on that pending
timeout. The client retains its private tab proof. `GET join-requests/current` can
recover accepted admission using the authenticated user or the existing signed
HttpOnly server session, so a new tab in the same guest session need not copy client
state. Session metadata stores only bounded meeting/request references, not a raw
secret. Raw guest proofs remain SHA256-checked with constant-time comparison.
Neither a display name nor an unverified request ID/localStorage claim grants access.

First-time guests/users still require host acceptance. A different guest cookie
session with the same name remains unapproved. Restored approval shows the existing
Join interface; no automatic opt-in to camera/microphone occurs. Clicking Join obtains
fresh server credentials rather than reusing a potentially expired cached JWT.
Login/Google/session regeneration is unchanged; guests who lose both session and
proof must request admission again. Voluntary leave/network loss do not revoke
admission. Host-only `POST admissions/:requestId/revoke` revokes server admission
and asks LiveKit to remove an active participant. Old request IDs cannot regain
credentials; a new request still needs host approval. Ended meetings deny all joins.

Database checks prevent new token issuance after revocation, including a recheck
after provisioning. Already issued/in-flight bearer tokens cannot be claimed to be
instantly recalled beyond provider removal behavior and the existing 60-second JWT
lifetime. This provider boundary remains a limitation; no authentication rewrite or
claim of absolute token revocation is made. The original host approval UI remains.

### Development default, privacy and rollback

Normal **`npm run dev`** now defaults to the permitted automatic local mode. The
runner sets both server/browser gates, enforces localhost binding and keeps the
same integrity/schema/cache/retry checks. `PHRASE_LOCAL_MODEL_LOADING=0` explicitly
opts out. `.env.example` and both READMEs document startup/rollback; actual `.env`
and `.env.local` files were not edited. Configure the existing public API URL to
point at the normal local backend for local testing. No new backend env variables
are required.

Production downloads remain hard-blocked regardless of accidental development flags;
private datasets are excluded from Next tracing. No private model was placed in
public assets, Git, CDN or deployment. Consent for distributing participant-derived,
extractable templates remains unestablished. Public release requires a separately
approved distribution policy and appropriate participant consent.

For rollback, stop recognition/server processes and use
`PHRASE_LOCAL_MODEL_LOADING=0 npm run dev` for the prior static default. Restore only
Phase 6.2 edits from `/tmp/lets-talk-phase62-baseline/` or a reviewed patch, preserving
all earlier uncommitted work. New source files are listed below for controlled removal.
Keep the additive database counter/collection/indexes and existing records; they
are inert when unused, and no destructive reverse migration is required. Browser
refresh closes the in-memory loader/session. No deployment was performed.


### Exact Phase 6.2 source/document changes

**online-meeting-platform/**

Modified:

* `.env.example`
* `PHRASE-TRAINING-V3.md`
* `README.md`
* `e2e/meeting-phrase.spec.ts`
* `playwright.meeting-phrase.config.ts`
* `scripts/dev.mjs`
* `src/@modules/captions/updated/CaptionPanelCopy.tsx`
* `src/@modules/captions/updated/LiveKitChatTransportCopy.ts`
* `src/@modules/meeting/components/updated/ConnectedMeetingCopy.tsx`
* `src/@modules/meeting/components/updated/MeetingControlsCopy.tsx`
* `src/@modules/meeting/components/updated/MeetingRoomCopy.tsx`
* `src/@modules/meeting/components/updated/MeetingSidebarCopy.tsx`
* `src/@modules/meeting/components/updated/ParticipantTileCopy.tsx`
* `src/@modules/meeting/components/updated/PreJoinCopy.tsx`
* `src/@modules/meeting/components/updated/meeting-approval-clientCopy.ts`
* `src/@modules/phrase-recognition/experimental/meeting-runtime.ts`
* `src/@modules/phrase-recognition/experimental/useMeetingPhrases.ts`
* `src/@modules/phrase-recognition/server/local-distribution.ts`
* `src/@modules/sign-recognition/session-owner.ts`

Created:

* `research/phrase-experimental/phase62-diagnostics.mts`
* `src/@modules/captions/updated/conversation-clientCopy.ts`
* `src/@modules/captions/updated/conversationCopy.ts`
* `src/@modules/captions/updated/useMeetingConversationCopy.ts`
* `src/@modules/meeting/components/updated/camera-sign-lifecycleCopy.ts`
* `tests/dev-configuration.test.mjs`
* `tests/meeting-reliability.test.mjs`

**online-meeting-platform-server/**

Modified:

* `README.md`
* `src/app/modules/livekit/livekit.service.ts`
* `src/app/modules/meeting/meeting.model.ts`
* `src/app/modules/meeting/updated/join-request.modelCopy.ts`
* `src/app/modules/meeting/updated/meeting.routesCopy.ts`
* `src/types/express.d.ts`
* `src/updated/serverCopy.ts`
* `tests/updated/waiting-room.testCopy.ts`

Created:

* `src/app/modules/meeting/updated/conversation.modelCopy.ts`
* `src/app/modules/meeting/updated/conversation.routesCopy.ts`
* `src/app/modules/meeting/updated/meeting-accessCopy.ts`
* `tests/updated/meeting-reliability.testCopy.ts`

The list is relative to the saved working-tree baseline, not HEAD, so it excludes
pre-existing Phase 5/6 and owner edits. No package/lockfile dependency change occurred.
Private diagnostic/parity/verification artifacts under `dataset/exports/phrase-v6.2/`
are intentionally excluded from source control. All original source datasets and
previous research outputs remain intact.


### Per-class grouped exploratory comparison

Same participant-held-out inputs, with gates calibrated from each training fold.
Entries are **correct accepted / wrong accepted / rejected**, not independent accuracy.
For unknown, “correct accepted” is always zero because unknown is rejection-only.

| Class | Recordings | Baseline | Top2 candidate |
| --- | ---: | ---: | ---: |
| Hello | 26 | 20 / 0 / 6 | 20 / 0 / 6 |
| Good Morning | 14 | 5 / 3 / 6 | 4 / 4 / 6 |
| Good Night | 14 | 3 / 3 / 8 | 0 / 1 / 13 |
| How Are You | 19 | 5 / 2 / 12 | 2 / 3 / 14 |
| I Am Fine | 19 | 10 / 0 / 9 | 10 / 0 / 9 |
| Good Afternoon | 14 | 5 / 3 / 6 | 1 / 2 / 11 |
| Unknown | 3 | 0 / 1 / 2 | 0 / 1 / 2 |

Unknown has only three recordings from one signer. No independent unknown-rejection
metric is available. Detailed class confusion matrices (including rejection column),
all per-fold radii, per-record distances and coverage are in the ignored private
`diagnostics.private.json`; no per-participant source arrays are published here.

Revocation also invalidates **all accepted/pending grants for that participant
identity in the meeting**, including duplicate approved requests left by earlier
rejoin behavior. A regression fixture explicitly creates duplicate accepted grants
and verifies they cannot supply a fresh token after revocation. No destructive
index migration/deduplication of existing JoinRequest records was performed. Provider
console removals alone do not update application admission; application revocation
must use the host-authorized endpoint. Revoked access has its own UI status rather
than being confused with a first-time rejected request.


### Final verification results and commands

**Frontend checks**

* Full `npm test`: **160/161 pass, zero skips**. The only failure is the unchanged
  `foundation.test.mjs` expectation that invalid auth return paths fall back to
  `/dashboard`; actual `safeReturnPath` intentionally returns `/`. Valid meeting
  return paths and rejection of open redirects still work. Authentication was not
  changed to satisfy that stale assertion.
* A restricted baseline run also reported the research CLI's empty stdout/JSON parse
  error; the full run with working subprocess support passes that test unchanged.
  Baseline restricted reporting grouped tests by file; final numbers above are the
  actual individual Node cases, not those file-level summaries.
* Final focused automatic model/privacy/dev/history/camera cases: **11/11 pass**,
  including a new production veto regression and canonical order under clock skew.
* Existing demo/meeting raw pipeline parity remains **217 completed events with
  identical features/decisions**, using all 109 recordings under both quiet policies.
  This verifies software equivalence, not independent/live accuracy.
* Actual Chromium numerical parity: **8/8**, maximum feature error **0**, distance
  error **0**; matching decisions identical. Observed per-window DTW **8.4–17.7 ms**.
* Production phrase-demo/research browser tests: **8/8 pass**. The actual experimental
  signer clip produced 21 frames, 86% hand coverage, 4.1 source FPS and 4.91 s span,
  then **rejected as Nearest known negative gesture**. The expected filename label was
  Good Morning; it did not influence recognition. The original GRU diagnostic reported
  29.9% confidence. These tests check actual execution/lifecycle, not correct video
  classification. Optional normal API session checks logged connection refusal while
  isolated page tests ran without the ordinary local backend; assertions passed.
* Final TypeScript, targeted frontend/script/test ESLint, production build and Git
  diff whitespace checks pass. No dependencies were added.

**Backend checks**

* `node --import tsx --test tests/updated/*.testCopy.ts`: **4/4 pass**, using disposable
  MongoMemoryServer databases and real Express/session/CSRF/Mongoose paths. The new
  comprehensive case verifies admission across the old timeout, fresh credentials,
  guest proof/session identity, different same-name guest, denied/revoked users,
  all-grant revocation, meeting termination, cross-meeting isolation, authoritative
  attribution, strict payloads, idempotency, pagination and storage-failure recovery.
  An intentionally injected storage write failure returns 503; the same ID then
  saves exactly once and incremental history handles its sequence gap.
* Full `npm test`: **4/6 pass**; the two failing files are pre-existing
  `foundation.test.ts` and `termination.test.ts`, which import a nonexistent
  `createApp` from `src/App.ts`. The active factory is `createAppCopy` in
  `src/updated/AppCopy.ts`. These failures occur at module import, before the old
  assertions run. Their authentication/legacy semantics were not rewritten.
* Backend TypeScript, ESLint and build pass. No tests targeted the configured live
  MongoDB, no destructive migration ran, and existing auth module hashes are unchanged.

**Actual meeting browser cases**

All **three meeting cases passed across completed runs**:

1. Automatic load/failure/retry/cache, static-mode switching, seven actual DTW
   captions, Hello→Hello, consecutive different phrases, idle/prolonged/unknown/
   incomplete rejection, two-participant delivery, sidebar closure, typed messaging,
   camera-off explicit restart, receiver refresh/history, sender reconnect and
   continuing audio/video counters; receiver model requests **0**, recognition opens
   no second camera stream. Final targeted case passed in **2.3 minutes**.
2. Real MediaPipe cold/warm initialization on a synthetic no-hand camera passed;
   no captions were emitted and the cached model was not downloaded again.
3. Guest first approval, same-cookie **new-tab rejoin and refresh without another
   host approval**, explicit Join/media choice, **both** typed/sign histories restored
   without duplicates, live events while an initial history snapshot is delayed,
   a different same-name guest still waiting, and camera-off during model loading
   and delayed tracker initialization passed. Final targeted case passed in **1.1
   minutes** (56.2-second test body). Generated asymmetric video, screenshots and
   detector-input pixel checks all show **red-left, blue-right**. Screenshots were
   visually inspected; no physical camera/signing test is claimed.

The latest combined command was **2 passed / 1 failed**: the main caption case could
not obtain credentials because LiveKit provisioning returned 503. Its later targeted
rerun passed. Earlier attempts included a static-canvas fixture that produced no
remote frames (fixed by continuously drawing the generated source), one guest-refresh
timeout, and subsequent host-join request timeouts/LiveKit 503s. Read-only provider
inspection also timed out at about eight seconds; later it recovered (477 ms), and
an isolated uniquely named room probe successfully created capacity 20, listed its
zero participants and deleted only that probe room. The final guest refresh test
passed after recovery. Do not portray this history as one clean combined green run.
No provider settings or production infrastructure were changed to hide the failures.

Startup timings varied across two completed real-detector pairs: tracker-to-first
result **3.128 s cold / 2.364 s warm** in one run and **5.928 s cold / 4.963 s warm**
in a later run. Total model preparation was **171.7 ms** with the server payload
already warm versus **682.4 ms** on the later first server load. Warm browser
restarts made no model requests and vendor WASM/data transfers were cached. Detector
initialize was 926.6/113.3 ms and 1361.2/306.0 ms; first graph send was about
2166/2203 ms and 4478/4545 ms. A no-hand first detector result is not a usable hand;
first accepted-hand latency is unavailable. These are development/headless observations,
not a physical benchmark or evidence of a universal startup speedup.

Final main-case **server-event timestamp → remote DOM** observations were
**1601, 240, 125, 196 and 283 ms**. An earlier passing run observed
106, 110, 251, 116 and 112 ms. The current canonical timestamp comes from stored event
creation, so these include persistence acknowledgement, notification, canonical history
fetch and React insertion after that timestamp. They are not SDK-only transport
latency, full persistence latency, physical sign-completion latency or a p95 study.
The earlier test log's old publish-to-DOM label was corrected. Physical latency,
sustained CPU/memory behavior and improved recognition accuracy remain unmeasured.

Actual commands included, from the corresponding repository:

```bash
# frontend
npm test
node --experimental-strip-types --test tests/dev-configuration.test.mjs tests/meeting-reliability.test.mjs tests/automatic-phrase-model.test.mjs
node --experimental-strip-types research/phrase-experimental/phase62-diagnostics.mts
node --experimental-strip-types research/phrase-experimental/browser-parity.mts dataset/exports/phrase-v6.2/stabilization-v1/browser-parity.private.json
npm run test:meeting-phrases
npm run test:meeting-phrases -- --grep 'automatic model loading'
npm run test:meeting-phrases -- --grep 'guest session'
PHRASE_LOCAL_ASSETS=1 COLLECTION_CAMERA=1 PHRASE_VIDEO=1 npx playwright test --config playwright.phrase.config.ts
npm run typecheck
# targeted npx eslint on every Phase 6.2 TS/TSX/MJS/MTS/test/config file
PHRASE_LOCAL_MODEL_LOADING=1 PHRASE_LOOPBACK_BOUND=1 NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS=1 NEXT_PUBLIC_LOCAL_RECOGNITION_ASSETS=1 npm run build
# backend
node --import tsx --test tests/updated/*.testCopy.ts
npm test
npm run typecheck
npm run lint
npm run build
# both repositories
# git diff --check
```

### Production build privacy hardening and integrity closure

A final deliberate localhost-only misconfiguration probe found that an otherwise
production build could return the manifest when **runtime NODE_ENV was wrongly set
to development**, in addition to both local flags. The old policy checked only the
runtime environment. Only the manifest status was read in that probe; no private
payload was distributed publicly and the temporary server was stopped immediately.

`server/local-distribution.ts` now has a **compile-time production veto**, using the
direct NODE_ENV expression that Next replaces at compilation, as well as all existing
runtime development/loopback/origin checks. A production artifact cannot be unlocked
by a mistaken runtime NODE_ENV. Its actual model manifest, model body and vendor
endpoints returned **404** under the deliberately mistaken development environment.
A regression also verifies that a production process vetoes a forged development
policy object. Normal development retains its permitted localhost behavior.

Production verification with development flags under normal production NODE_ENV
returned `/phrase-demo` and `/research/data-collection` **200**, while manifest,
model body, vendor route, direct dataset URL and root private-model URL were **404**.
All **18** production trace manifests contain zero private dataset/JSON entries.
The public/static scan found no source recording UUID or complete distinctive
geometry feature row from the private model. Local verification servers were stopped.

The original frozen prepared hash still matches the approval and freeze manifest:
`54c1ecb63961a0cec2b64d60eb6bae876a1fa01075d0e81e610dd150fe2e9329`.
All **38 preserved Phase 3 artifacts**, all **six** source JSON hashes and the original
application model SHA remain unchanged. All **23 frontend public/auth files** and
**four backend auth files** in the baseline comparison remain unchanged. Authentication
logic, Google login code, original public models and datasets were preserved.

The last source review also removed the Message tab's secondary wall-clock sort:
it now keeps canonical server-sequence order, avoiding cross-process clock-skew
reordering after a correctly merged history. Camera-off click invalidates recognition
before the SDK mute await and keeps the hand unavailable during camera transitions.
Initialization/capture errors remain visible after safe deactivation instead of
being replaced with a misleading model-ready status.

### Physical owner checklist and remaining limits

1. Start the existing backend normally; verify the existing local API URL/origin and
   MongoDB/LiveKit configuration. In the frontend run **`npm run dev`** and open
   **http://localhost:3000/dashboard**. No special phrase environment command or JSON
   file selection is required unless you explicitly opted out with `=0`.
2. Create a meeting, join with your chosen devices, and admit a second browser
   profile/guest once. Open the same meeting later, press Join and verify no new host
   request for the same authenticated identity or guest session.
3. Send a typed message and a supported sign. Leave/rejoin and refresh; verify both
   histories, names/timestamps, no duplicates and new real-time entries in the correct
   tabs. A new meeting must start empty; an ended meeting must reject old links.
4. Enable the hand button, wait for Listening, then test all six phrases, especially
   Good Afternoon and How Are You versus I Am Fine. Rejection should be understandable
   and recover to Listening. Unsupported/idle/incomplete movements must not caption.
   Repeat Hello after a natural pause; a single held pose should not repeatedly caption.
5. While loading, listening or signing, turn the camera off: the hand must become
   inactive/unavailable. Turn the camera on: it must remain off until explicitly
   enabled. Check sidebar-closed behavior, device replacement and reconnect.
6. Hold an asymmetric printed reference and check unmirrored local/remote orientation.
   Check normal typed messaging, microphone/audio/video and the independent static,
   `/phrase-demo` and research collection paths. No extra training recording is required.

Remaining limits: sparse signer/class coverage, inadequate independent unknown data,
retained Good Afternoon/How→Fine errors, live-vs-recorded boundary/camera differences,
provider availability and already-issued token revocation limits, asynchronous TTL
cleanup after end, and a bounded browser history view. Physical signing was not
performed by the agent. Public model distribution remains blocked by consent and
approval requirements. The software fixes do not certify production readiness or
unrestricted Bangla Sign Language translation.

For durable rollback, the new ignored private source-baseline archive/manifest keep
only pre-Phase-6.2 versions of touched source/document files, including pre-existing
uncommitted edits. Extract to a temporary review directory before restoring selected
files; remove only the explicitly listed newly created source files if rolling back
that functionality. Prefer the `PHRASE_LOCAL_MODEL_LOADING=0` opt-out to disable local
automatic phrases while retaining admission/history/security fixes. Preserve revoked
records: an older UI may require clearing a stale tab request reference and requesting
approval again; do not delete database records to make rollback appear seamless.


Final private evidence files are under `dataset/exports/phrase-v6.2/stabilization-v1/`:
`predeclared.private.json`, `diagnostics.private.json`, `browser-parity.private.json`,
`startup-observations.private.json` and `verification.private.json`.
Use **`source-baseline-v2.private.tar.gz`** with
**`source-baseline-v2-manifest.private.json`** for rollback review; it includes all
27 modified pre-task source/document versions (19 frontend, eight backend).
The earlier source-baseline archive/manifest are retained as intermediate evidence;
v2 also includes the subsequently hardened production distribution policy file.
Seven frontend and four backend source/test files were newly created, as listed above.
All evidence/backups remain Git-ignored, mode 600 inside the private directory;
none is an application public asset or deployed model package.

The current real frontend development configuration was checked read-only: its API
points to `localhost:5000/api` and the local-model opt-out is not set. Real environment
files were preserved. The private-model status unit case skips on public/source-only
checkouts that lack the ignored private artifact; it executed here with zero skips.

## Phase 6.3 — Participant physical left/right presentation (2026-12-01)

The clarified requirement is mirror-style presentation: a participant's physical
left hand/body movement appears on the displayed left, for local **and remote**
cameras. Reversed text is acceptable. This supersedes the earlier readable-text/
unmirrored-preview policy and the Phase 6.2 orientation claim above.

**Confirmed cause:** the active meeting route exports
`src/app/meeting/[roomId]/updated/MeetingPageCopy.tsx`, which renders
`MeetingRoomCopy` → `ConnectedMeetingCopy` → `ParticipantGridCopy` →
`ParticipantTileCopy`. The local `VideoTrack` explicitly used `transform: none;
scale: 1`; remote tiles had no mirror; `PreJoinCopy`'s flip had been removed.
Those settings preserve the raw facing-camera image, putting physical left on
displayed right. Installed LiveKit rendering/hooks and imported global CSS did
not add another flip; computed browser styles confirmed no ancestor flips.

**Minimal runtime changes:** `ParticipantTileCopy.tsx` now applies exactly one
`transform: scaleX(-1); scale: 1` to camera-source videos, independent of local/
remote identity. Non-camera sources receive no mirror style, protecting screen
shares. `PreJoinCopy.tsx` uses the same presentation transform. Participant names,
controls and containers are not flipped. No capture, outgoing track or recognition
code was changed; no dependency or UI control was added.

**Actual browser evidence:** new `e2e/meeting-orientation.spec.ts` and dedicated
`playwright.orientation.config.ts` use two actual LiveKit browser participants,
the existing isolated temporary test API/database, and a synthetic person facing
the camera. Physical RIGHT is blue at raw-image left; physical LEFT is red at
raw-image right, with an identifiable raised left hand. Browser-composited pixels
are checked against both raw and reflected references, accounting for object-cover.
The ordinary camera source pixels are checked separately through `drawImage(video)`.
The opt-in test is skipped by generic browser configurations.

- Before: five checks reproduced physical left on displayed right in pre-join,
  both local tiles and remote reception in both directions. Raw-reference pixel
  error was 0.64–8.52/255; mirrored-reference error was 131.63–137.78/255.
- After: **23/23 stage checks passed** in one browser test (1.4 minutes). Physical
  left/red/raised hand appeared on displayed left, physical right/blue on right.
  Mirrored-reference error was 0.54–9.87/255 versus 122.00–138.05 against raw.
  Checked pre-join, local/remote in both directions, camera off/on, responsive grids
  at 390/780/1440 pixels on sender/receiver, participant-container Fullscreen API,
  real MediaPipe/model startup with Sign Language Mode active, refresh and explicit
  leave/rejoin. All video elements had one reflection matrix, unit individual scale,
  and untransformed ancestors. Original source pixels stayed blue-left/red-right
  even on the receiving participant: outgoing media was not mirrored.
- Before/after screenshots and computed styles are retained locally under
  `/tmp/phase63-mirrored/{before,after}/`; each contains `observations.json`.
  Local, remote and rejoined screenshots were visually inspected.

The existing `e2e/meeting-phrase.spec.ts` assertions were updated to the new visual
policy while retaining its original **unmirrored detector-input** assertions and
camera cancellation/history/caption checks. Relevant node regressions passed
**35/35**, including recorded-dataset preprocessing/prediction parity, borrowed
camera ownership, lifecycle, captions and local-development privacy. TypeScript
and targeted ESLint passed. The existing guest browser regression also passed
(1.2 minutes): original detector input orientation, camera cancellation, actual
captions, both restored message histories, refresh/rejoin without renewed approval,
and a same-name independent guest still requiring approval. The production build
passed with exit 0. All test services were stopped after verification.
The first baseline browser attempt failed before meeting join because the LiveKit
service reported unavailable; the subsequent baseline run passed without app changes.

Integrity checks confirm **262 protected recognition/research/public/model/dataset
files unchanged** by SHA-256, including preprocessing, handedness, geometry/DTW,
thresholds, static/phrase models and private training artifacts. Authentication,
backend, admission, both message channels, model loading and camera/sign lifecycle
source were not changed. No training, push or deployment was performed.

Limitations: this was synthetic browser verification, not a physical webcam test.
The active UI implements the responsive grid, with no separate speaker-layout or
screen-share renderer/control. Fullscreen was tested through the browser's API on
the existing participant tile; no new layout or screen-sharing UI was introduced.
Camera-source scoping leaves screen-sharing content outside the reflection rule.


## Phase 7.3 — Safe production preparation (2026-12-01)

The owner explicitly retained Passport. Authentication/session/account/CSRF code,
meeting and message implementations, recognition preprocessing/thresholds, models,
datasets, automatic local loading and Phase 6.3 camera presentation were preserved.
SHA-256 verification found zero changes across 302 frontend protected files and 27
backend source files; all environment files were preserved. Existing untracked ZIPs
were left alone; no ZIP, deployment, commit, push, training or live DB change occurred.

Minimal preparation: Next.js 16.1.3 → 16.4.6 within major 16; targeted compatible
security lockfile updates; explicit public HTTPS API URL required for production
builds; image optimizer restricted to existing Unsplash/standard Google hosts;
stale safe-return assertions and backend test imports/fixtures corrected to test
the actual active admission flow. The existing ESLint preset and baseline Hooks
plugin were retained rather than rewriting meeting/recognition code for new rules.
Final npm audits reported zero known advisories in both dependency trees.

Actual verification: frontend node suite 163/163 and backend suite 20/20, no skips;
frontend/backend TypeScript, backend lint/build and changed-frontend-file lint passed.
Full frontend lint retains its baseline two console errors in `phrase-pilot/train.mts`
and one existing `RoomIdSync` hook warning. Production frontend build passed with a
controlled HTTPS test API URL; an actual loopback-URL build correctly failed.
An isolated built backend smoke test verified production cookies/CORS, OAuth state
and callback configuration without real Google authentication or production data.

Real browser tests: email/session flow passed; two-participant synthetic-camera
orientation passed all 23 checks; automatic loading/retry/repeated phrase captions
and real MediaPipe startup passed. Initial combined meeting tests had two passes
and one guest-history failure after a concurrent config edit restarted the dev
server. The guest-history test passed on a stable focused rerun, including restored
Message/Sign Message histories, refresh/rejoin without renewed approval and a
separate guest still waiting. This is not claimed as one clean combined run or
physical webcam verification. Recorded replay is not independent signer evaluation.

Production probes returned 200 for all three demo/research routes, 404 for private
model/manifest/vendor/direct-file access despite enabling flags, 200 for local logo
optimization and 400 for an unapproved remote image. Eighteen route/root traces had no
private dataset/file entries. Sampled private identifiers/features were absent from
public/static assets. The production bundle embedded the explicit test API URL,
not the local development API. Rebuild with the owner's hosting settings before
any approved release; the local verification artifact uses a placeholder URL.

Render settings were not accessed or changed; the owner's configured production
values are not inferred from local env files. One-hop proxy trust and existing
CORS/cookie behavior remain unchanged pending verified hosting topology. A historical
credential-shaped MongoDB URI was confirmed without exposing it; credential
revocation/rotation and any history remediation remain owner actions. Private
participant-derived model production delivery remains blocked and approval-dependent.
This phase is not a full production GO or unrestricted Bangla sentence translation.

Detailed file list, dependency changes, executed checks, limitations, owner checklist
and rollback instructions: [Phase 7.3 report](PHASE-7.3-PRODUCTION-PREPARATION.md).
Selected pre-task rollback copies and a revision manifest are private under
`/tmp/phase73-rollback/` while this environment remains available. No models or
participant recordings are included in those rollback copies.
