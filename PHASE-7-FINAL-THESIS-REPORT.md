# Phase 7 — Final Thesis Report: Seven-Class BdSL Phrase Recognition

**Reporting basis:** previously recorded Phase 1–6 reports, training logs and one-shot Phase 6 results. This documentation task did not train, tune, or rerun evaluation.

## 1. Executive summary and workflow status

This thesis experiment compares three scratch-trained seven-class phrase classifiers (Baseline, GRU, LSTM) using signer-disjoint partitions and `[32,128]` phrase-frame-index features. The saved validation records select LSTM. The recorded one-shot P003 test result is 60.4% accuracy for both GRU and LSTM; macro F1 is 0.435 for GRU and 0.466 for LSTM. P003 has no Unknown examples, so the experiment does not establish open-set Unknown rejection performance. This is a limited-vocabulary phrase classifier, not unrestricted Bangla Sign Language sentence translation.

| Phase | Status in existing records | Evidence |
|---|---|---|
| 1 — Compatibility/readiness | Closed | `RETRAINING-COMPATIBILITY-AUDIT.md` |
| 2 — Sample quality | Closed; owner accepted one valid capture-gap warning | `PHASE-2-QUALITY-REPORT.md` |
| 3 — Split verification | Closed | `PHASE-3-SPLIT-VERIFICATION.md` |
| 4 — Baseline and GRU scratch training | Completed in saved Colab logs | Phase 4 training logs |
| 5 — LSTM scratch training | Completed in saved Colab log | Phase 5 LSTM training log |
| 6 — One-shot P003 evaluation | Completed per results and lock artifacts | `evaluation_results.json`, `test-evaluated.lock` |
| 7 — Documentation and figures | Completed by this report set | This report and Phase 7 figures |

## 2. Dataset methodology

The approved dataset contains 328 unique recordings from five pseudonymous participants, P001–P005. Features use `phrase-frame-index-v1`, 32 temporal steps and 128 values per step: 63 Right-hand coordinates, 63 Left-hand coordinates, Right and Left presence masks. The seven label indices are:

| Index | Label ID | Phrase |
|---:|---|---|
| 0 | `hello` | হ্যালো |
| 1 | `good_morning` | শুভ সকাল |
| 2 | `good_night` | শুভরাত্রি |
| 3 | `how_are_you` | আপনি কেমন আছেন? |
| 4 | `i_am_fine` | আমি ভালো আছি |
| 5 | `good_afternoon` | শুভ অপরাহ্ণ |
| 6 | `unknown` | অচেনা বা অসমর্থিত ইশারা |

The Phase 2 audit validated 219 newer-cohort recordings; the owner retained the single valid sample carrying a capture-gap warning. The signer-disjoint split is Train 218 (P001/P002/P005), Validation 62 (P004), Test 48 (P003), with no signer/session leakage. Class counts by index 0–6 are Train `[38,33,28,39,37,28,15]`, Validation `[10,7,10,10,10,5,10]`, and Test `[18,6,6,6,6,6,0]`. P005 lacks classes 2 and 5. P003 has zero class 6 (`unknown`). The held-out partition is not used for training or validation selection; the training logs say `testDataUsed: false`.

## 3. Architectures and frozen training configuration

The recovered configuration records seed 42, Adam learning rate 0.001, batch size 8, maximum 60 epochs, patience 8, minimum delta 0.0001, class weighting enabled, augmentation disabled, scratch initialization, and 16-unit recurrent candidates with dropout 0.2. The Baseline is `GlobalAveragePooling1D → Dense(7, softmax)`; GRU and LSTM are `Masking(0) → GRU/LSTM(16) → Dropout(0.2) → Dense(16, relu) → Dense(7, softmax)`. The audit records categorical cross-entropy. The saved run records report trainable parameter counts of 903 (Baseline), 7,399 (GRU), and 9,671 (LSTM). The separate 36-class alphabet system and its assets are outside this phrase experiment and remain untouched.

## 4. Training curves and validation selection

![Training and validation loss](dataset/exports/phrase-v3/colab-v2/phase7-figures/training_loss_curves.svg)

![Training and validation accuracy](dataset/exports/phrase-v3/colab-v2/phase7-figures/training_accuracy_curves.svg)

| Candidate | Best epoch / epochs run | Best validation loss | Validation accuracy at best | Elapsed seconds |
|---|---:|---:|---:|---:|
| Baseline | 60 / 60 | 1.0152 | 0.645 | 13.28 | 3.12.13 | 2.20.0 |
| GRU | 18 / 26 | 0.9294 | 0.710 | 21.89 | 3.12.13 | 2.20.0 |
| LSTM | 24 / 32 | 0.5898 | 0.774 | 24.37 | 3.12.13 | 2.20.0 |

Best model selection and threshold calibration are validation-only according to the recorded workflow. The selected LSTM threshold is 0.80; Baseline 0.55 and GRU 0.60. The fixed-0.80 results are also reported separately below.

## 5. Held-out evaluation and model comparison (P003, n=48)

### Overall metrics at calibrated operating points

| Model | Accuracy | Loss | Macro P | Macro R | Macro F1 | Calibrated threshold |
|---|---:|---:|---:|---:|---:|---:|
| BASELINE | 0.5625 | 0.9376 | 0.5249 | 0.4537 | 0.4239 | 0.55 |
| GRU | 0.6042 | 1.5278 | 0.4421 | 0.4722 | 0.4353 | 0.60 |
| LSTM | 0.6042 | 1.1611 | 0.4931 | 0.5093 | 0.4658 | 0.80 |

The accuracy is identical between calibrated and fixed-0.80 records for each model, while broadcast/rejection rates change with the threshold. See `PHASE-6-EVALUATION-REPORT.md` for the full fixed-0.80 comparison, rejection rates, latency and model-size table.

### Per-class precision, recall and F1

| Model | Class | Support | Predicted | Precision | Recall | F1 |
|---|---|---:|---:|---:|---:|---:|
| BASELINE | 0 `hello` | 18 | 16 | 1.000 | 0.889 | 0.941 |
| BASELINE | 1 `good_morning` | 6 | 0 | — | 0.000 | 0.000 |
| BASELINE | 2 `good_night` | 6 | 3 | 0.333 | 0.167 | 0.222 |
| BASELINE | 3 `how_are_you` | 6 | 2 | 1.000 | 0.333 | 0.500 |
| BASELINE | 4 `i_am_fine` | 6 | 4 | 0.500 | 0.333 | 0.400 |
| BASELINE | 5 `good_afternoon` | 6 | 19 | 0.316 | 1.000 | 0.480 |
| BASELINE | 6 `unknown` | 0 | 4 | 0.000 | — | — |
| GRU | 0 `hello` | 18 | 18 | 1.000 | 1.000 | 1.000 |
| GRU | 1 `good_morning` | 6 | 2 | 0.500 | 0.167 | 0.250 |
| GRU | 2 `good_night` | 6 | 9 | 0.333 | 0.500 | 0.400 |
| GRU | 3 `how_are_you` | 6 | 2 | 0.000 | 0.000 | 0.000 |
| GRU | 4 `i_am_fine` | 6 | 8 | 0.375 | 0.500 | 0.429 |
| GRU | 5 `good_afternoon` | 6 | 9 | 0.444 | 0.667 | 0.533 |
| GRU | 6 `unknown` | 0 | 0 | — | — | — |
| LSTM | 0 `hello` | 18 | 16 | 1.000 | 0.889 | 0.941 |
| LSTM | 1 `good_morning` | 6 | 3 | 0.333 | 0.167 | 0.222 |
| LSTM | 2 `good_night` | 6 | 4 | 1.000 | 0.667 | 0.800 |
| LSTM | 3 `how_are_you` | 6 | 8 | 0.250 | 0.333 | 0.286 |
| LSTM | 4 `i_am_fine` | 6 | 0 | — | 0.000 | 0.000 |
| LSTM | 5 `good_afternoon` | 6 | 16 | 0.375 | 1.000 | 0.545 |
| LSTM | 6 `unknown` | 0 | 1 | 0.000 | — | — |

Undefined values are shown as em dash. Class 6 support is zero in the held-out set; do not interpret its undefined recall as success or failure.

### Confusion matrices

![P003 confusion matrices](dataset/exports/phrase-v3/colab-v2/phase7-figures/confusion_matrices_p003.svg)

The complete integer matrices are included in `PHASE-6-EVALUATION-REPORT.md`. Class order is indices 0 through 6 in the vocabulary table above.

### Open-set broadcast analysis

There are 0 true Unknown test examples. The stored `unknownFalseAcceptRate` is therefore null/undefined for all candidates; independent Unknown rejection cannot be evaluated. At fixed threshold 0.80, recorded wrong-broadcast rates are Baseline 0.000, GRU 0.000, LSTM 0.104; correct-broadcast rates are 0.063, 0.021 and 0.458 respectively. These rates describe this supported-only test cohort and are not unknown false-accept estimates.

### Size and CPU latency

| Model | Parameters | Keras bytes | Mean / median / P95 latency (ms) |
|---|---:|---:|---:|
| BASELINE | 903 | 28,982 | 4.258 / 3.564 / 7.922 |
| GRU | 7,399 | 122,179 | 178.382 / 160.659 / 255.953 |
| LSTM | 9,671 | 149,447 | 141.852 / 129.015 / 195.525 |

These are saved evaluation-runtime measurements, not browser inference or full meeting latency. The LSTM has the largest recorded file and latency among the recurrent candidates, while its P003 accuracy matches GRU and its macro F1 is modestly higher.

## 6. Limitations and threats to validity

- Only five participants are represented. P001 accounts for 54% of all recordings and 63.2% of non-test recordings, as documented in the dataset audit.
- P005 is missing classes 2 and 5; P003 is missing Unknown/class 6. The latter prevents independent held-out unknown-rejection metrics.
- Several phrase classes have only six P003 samples, so class metrics have high sampling uncertainty. Confusions on this unseen signer are visible in the matrices.
- One valid capture-gap warning sample was retained by owner decision. The data quality report records that warning.
- The selected model is selected from one validation signer, P004. Performance across a broader signer population remains unmeasured.
- Keras/Colab-to-browser TensorFlow.js prediction parity has not been established by these artifacts.
- The production meeting recognizer uses the separate geometry+DTW path; these neural experiment artifacts do not by themselves replace or validate that active meeting recognizer.
- The reported phrase vocabulary is a fixed pilot set. It is not unrestricted sign-language translation.

## 7. Reproducibility and artifact provenance

### Training and evaluation environment

Saved logs record Python 3.12.13, TensorFlow 2.20.0, NumPy 2.0.2 and `/device:CPU:0`. All three logs report seed 42, scratch initialization, `testDataUsed: false`, train/validation view SHA-256 `1abbf367df2a341a59787a190499137efba91068e5071160b14df202d25f1edc`, frozen configuration canonical SHA-256 `322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5` (byte SHA-256 `2ff2701df786ee55b7b896dc66097cc27238a5cd69c50ba86de7a9ef0545c04d`). The saved results report P003 input SHA-256 `8a073f3957bc0217e403ab7ff7a51baff749fd5b1e415b4a03e49f9eda704a12` and each Keras artifact hash. Checkpoint hashes below are values recorded inside the logs/results and were not recomputed from checkpoint bytes in this documentation-only phase.

### Input artifact byte hashes

| Artifact | SHA-256 |
|---|---|
{inputs}

### Model artifact identities recorded by training/evaluation records

| Candidate | Keras path | SHA-256 recorded in logs/results |
|---|---|---|
| Baseline | `dataset/exports/phrase-v3/colab-v2/phase4-baseline-gru/baseline/baseline_v2.keras` | `{logs['Baseline']['kerasFileSha256']}` |
| GRU | `dataset/exports/phrase-v3/colab-v2/phase4-baseline-gru/gru/gru_v2.keras` | `{logs['GRU']['kerasFileSha256']}` |
| LSTM | `dataset/exports/phrase-v3/colab-v2/phase5-lstm/lstm/lstm_v2.keras` | `{logs['LSTM']['kerasFileSha256']}` |

### Generated figure hashes

| Figure | SHA-256 |
|---|---|
{figrows}

The approved split/view identities, source manifest and dataset provenance are documented in the Phase 2 and Phase 3 reports. No source dataset, prepared dataset, checkpoint, model, or alphabet asset was changed to create these documents and aggregate figures.

## Workflow closeout

Phase 7 reporting is complete from the named artifacts. This report does not assert that these artifacts prove every prior operational control independently; it records the saved workflow evidence and its limitations. No training, tuning, held-out test re-evaluation, model export, or deployment was performed during Phase 7 documentation.
