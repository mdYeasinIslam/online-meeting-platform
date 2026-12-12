# Phase 2 — New Sample Quality and Label Audit

**Audit date:** 2026-12-12
**Scope:** Newly collected bundle cohort under `dataset/phrase-training/phrase-training-v2/`. The six earlier top-level bundles were previously audited in Phase 1 and were not reopened here because the held-out P003 signer must remain inaccessible. No held-out test features or predictions were inspected.

## Findings

Nine newer JSON bundles were found in the v2 directory. No additional raw phrase-training bundles were found elsewhere in the repository. The nine bundles contain 219 recordings from P001/S003, P004/S001 and P005/S001. All nine bundles passed the existing envelope and per-sample validator (`decodePhraseBundle()` and `validatePhraseSample()` in `src/@modules/research/phrase-training/dataset.ts`); all use schema version 1, kind `bdsl-phrase-training`, preprocessing `phrase-frame-index-v1`, vocabulary `bdsl-phrase-v3-pilot-v1`, and input shape `[32,128]`.

| Participant/session | Files | Recordings | Class counts for labels 0–6 | Quality / disposition |
|---|---:|---:|---|---|
| P001/S003 | 5 | 126 | `[20,20,20,21,19,20,6]` | 125 accepted; 1 accepted with warning |
| P004/S001 | 3 | 62 | `[10,7,10,10,10,5,10]` | 62 accepted |
| P005/S001 | 1 | 31 | `[10,5,0,5,5,0,6]` | 31 accepted; classes 2 (`good_night`) and 5 (`good_afternoon`) absent |
| **Total** | **9** | **219** | **`[40,32,30,36,34,25,22]`** | **218 accepted; 1 accepted with warning** |

The class-count order is: 0 `hello`, 1 `good_morning`, 2 `good_night`, 3 `how_are_you`, 4 `i_am_fine`, 5 `good_afternoon`, 6 `unknown`. The seven-class vocabulary itself is unchanged.

| New bundle | Bytes | Samples | Class counts 0–6 | SHA-256 |
|---|---:|---:|---|---|
| `Masud bdsl-phrase-training-1797011051442-part-1.json` | 5,102,249 | 28 | `[10,0,0,8,10,0,0]` | `55b7fec599603e7a6e5f69e7d85b4f44ff824866c57d2da37d07ee53138f62b8` |
| `arafat-bdsl-phrase-training-1797011104161-part-1.json` | 4,508,934 | 31 | `[10,5,0,5,5,0,6]` | `a243bba961dc962bff47565cfcc9b97d8f0767fc566791aa863db58135dad2fe` |
| `masud bdsl-phrase-training-1797011053135-part-2.json` | 5,209,757 | 21 | `[0,4,10,2,0,5,0]` | `28fba5d7e3cb029009dda87cbd799e720c3649064951aea93d0711d05ae390a7` |
| `masud bdsl-phrase-training-1797011062814-part-3.json` | 2,065,349 | 13 | `[0,3,0,0,0,0,10]` | `97c7ff20ac0a4aa32f0a70122d54c41970e95b2171c4bf47a91c113d4ac42f97` |
| `yeasin-P1S3-bdsl-phrase-training-1796931669637-part-5.json` | 5,133,729 | 38 | `[20,18,0,0,0,0,0]` | `f5607eefd5c9542c4ed274d216e0ae40dbab0c992bcacf9240368a254de526e3` |
| `yeasin-P1S3-bdsl-phrase-training-1796931672643-part-2.json` | 5,221,846 | 24 | `[0,2,20,2,0,0,0]` | `dd710b1adc5c78128f2721e1861cbec299ea0463f8a777f0268db5a95910502f` |
| `yeasin-P1S3-bdsl-phrase-training-1796931673564-part-3.json` | 5,063,963 | 21 | `[0,0,0,19,2,0,0]` | `b3392241850319791204a898464a4aa418c6039e0b17834712e215ac271a88a5` |
| `yeasin-P1S3-bdsl-phrase-training-1796931674442-part-4.json` | 3,015,730 | 17 | `[0,0,0,0,17,0,0]` | `da126f3eceadf9cd09da08e7efa1be0df649983e97588ff582ceabba25aeedfe` |
| `yeasin-P1S3bdsl-phrase-training-1796932369957-part-1.json` | 4,376,271 | 26 | `[0,0,0,0,0,20,6]` | `10d5dd45956e50ea449c3a867d51beee52a6b693c0a32ae7269664d0c23739fe` |

All nine source-file SHA-256 values are distinct.

## Validation and duplicate results

- All 219 rows have label IDs aligned with their numeric labels and the fixed seven-class map. All have confirmed consent and `labelReview.pilotAcknowledged === true`.
- All 219 have finite float32 `[32,128]` features, valid binary masks, zero coordinates for absent hands, and at least 8 active feature frames. Raw-frame preprocessing and stored features were checked by the existing validator. Resolution is 640×480 for all; duration ranges from 4,000 to 6,000 ms.
- **Rejected:** 0. **Deduplicated:** 0. **Duplicate IDs, feature hashes, raw-frame hashes, or label/signer conflicts within this cohort:** 0. No exact duplicate bundle SHA-256 values.
- One warning sample: `yeasin-P1S3bdsl-phrase-training-1796932369957-part-1.json`, row index 10, sample `4746bf45-bedd-447d-ad2e-277a532cad48`, P001/S003, label 5. Its recorded `quality.status` is `warning`; capture gaps exceed 250 ms and shared preprocessing may reject interpolation. It passed the current feature validator. The Project Owner explicitly approved keeping it; its quality warning remains recorded.
- No other quality warnings were found.

## Prepared-v2 membership

All 219 of these rows are already included in the existing hash-verified train/validation view: each source file/index, participant, session, sample ID, label and feature array matched exactly. There are **0 unmerged rows** among the newly collected bundles. The view contains only train and validation; this comparison did not inspect the held-out P003 partition or its features. Thus these files are not additional samples to merge into a new prepared dataset.

## Disposition and verdict

Disposition: **218 APPROVED; 1 APPROVED WITH WARNING; 0 REJECTED; 0 DEDUPLICATED.** P005 lacks classes 2 and 5, although all seven labels are represented across the combined cohort.

**Owner decision (2026-12-12):** keep the valid P001/S003 capture-gap warning sample so the approved Prepared-v2 and Phase 1 hash bindings remain unchanged. The owner also confirmed there are no additional unmerged JSON files for this retraining cycle.

**Phase 2 verdict: CLOSED.** All 219 new-cohort rows are already included in Prepared-v2's non-test train/validation view. No new dataset merge is needed; no Phase 3 split or merge was performed as part of the original Phase 2 audit.

## Read-only checks performed

- Imported and called `auditDataset()` only on `dataset/phrase-training/phrase-training-v2/`; it reported 219 valid occurrences, zero exclusions, zero duplicate IDs/features, and zero conflict components. Its output was kept in memory.
- Read the existing train/validation view through `readTrainValidationView()` and compared source references and rows. Result: 219 exact matches, 0 missing, 0 mismatches. No test partition data was read.
- Searched repository JSON paths for additional raw phrase-training bundles; none were found outside the two phrase-training directories.
- No training, evaluation, split generation, dataset preparation, or artifact modification occurred.
