# GRU/LSTM Retraining Compatibility Audit

**Audit type:** read-only workspace and dataset audit  
**Audit date:** 2026-12-12  
**Scope:** seven-class phrase pipeline and the JSON bundles currently present in this repository  
**Outcome:** the frozen in-repository dataset is compatible with the current phrase GRU/LSTM pipeline. The prior in-repository training configuration is recoverable from existing artifacts, but no original Colab notebook was found. A newly authorized production run is not cleared.

## 1. Executive assessment

The current seven-class phrase pipeline implements both GRU and LSTM candidates over the same `[32,128]` features and fixed seven-class label order. The current GRU and LSTM architecture definitions and training settings are available in `research/phrase/train.ts`. A prior `run-v1` contains trained baseline, GRU and LSTM TensorFlow.js artifacts; the selected candidate recorded in its selection/completion files is LSTM.

The 15 source JSON bundles in `dataset/phrase-training/` and its `phrase-training-v2/` subdirectory contain 349 valid recording occurrences. The current source audit identifies 21 repeated-ID / exact-feature conflict groups. The already frozen Prepared-v2 artifact resolves the owner-approved attribution copies and contains 328 unique samples: 218 train, 62 validation and 48 held-out test. Both GRU and LSTM accept its feature shape and vocabulary. P003 remains the test signer and has **zero Unknown samples**, so independent test performance for Unknown cannot be estimated from this split.

This is a compatibility finding, not authorization to train. The production Phase 6 gate currently requires a generated and hash-verified train/validation-only view and a valid signed authorization. Neither a view nor an approval in the verifier's required location is present. The current in-repository settings are recoverable from several existing artifacts; no original Google Colab notebook was found, so equivalence to any external Colab run remains unverified. Do not describe the in-repository config as the original Colab config without that evidence.

## 2. Existing model and training pipeline

### Seven-class phrase GRU and LSTM

The relevant implementation is `research/phrase/train.ts`:

- `Architecture` permits `gru`, `lstm` and a non-recurrent `baseline` candidate (line 12).
- The checked-in default configuration is seed `42`, 16 recurrent units, dropout `0.2`, Adam learning rate `0.001`, batch size `8`, maximum `60` epochs, patience `8`, minimum validation-loss improvement `0.0001`, class weighting enabled, augmentation disabled (lines 13–18).
- `buildModel()` uses input `[32,128]`; the GRU/LSTM path is `Masking(0) → GRU/LSTM(16) → Dropout(0.2) → Dense(16, relu) → Dense(7, softmax)`. Compilation uses Adam and categorical cross-entropy with accuracy as a metric (lines 20–33).
- `research/phrase/metrics.ts:2–23` defines evaluation outputs: categorical loss, accuracy, macro and per-class precision/recall/F1, confusion matrix, and threshold-based unknown false-accept / supported false-reject / wrong-broadcast measures. Undefined classes remain unavailable rather than inferred.
- `fit()` trains only on its `train` argument, supplies validation data for early stopping/model selection, and does not use test rows (lines 57–80). `trainAuthorizedView()` obtains those partitions from the validated view and loops over the configured architectures (lines 84–108).
- Run-v1's saved training records indicate 60 epochs were attempted for each candidate; best epochs were 60 for baseline, 60 for GRU and 54 for LSTM. The saved validation losses are historical artifacts, not a guarantee of reproducibility or generalization.

The saved run configuration is in `dataset/exports/phrase-v3/run-v1/run.json` and `lstm/training-config.json`. The same config is recorded in `dataset/exports/phrase-v3/prepared-v1/training-config.json` and `dataset/reports/phrase-v3-config.local.json`. These artifacts recover the settings used by the in-repository TensorFlow.js run; they are **not** evidence that an external Colab notebook used the same settings.

### Historical candidate artifacts

`dataset/exports/phrase-v3/run-v1/` contains:

| Candidate | Model/checkpoint artifacts | Training record |
|---|---|---|
| GRU | `gru/model.json`, `gru/weights.bin` (29,404 bytes) | `gru/training.json` |
| LSTM | `lstm/model.json`, `lstm/weights.bin` (38,684 bytes) | `lstm/training.json` |
| Baseline | `baseline/model.json`, `baseline/weights.bin` (3,612 bytes) | `baseline/training.json` |

`selection.json` and `completed.json` name LSTM as the selected candidate. This does not mean GRU or LSTM weights were fine-tuned: a future scratch run must create a new run directory and new weights. Do not overwrite `run-v1`.

There is a provenance inconsistency: `run-v1/run.json` currently says `status: "running"`, while `completed.json` records final training and `selection.json` selects LSTM. Current `research/phrase/train.ts` updates the run status to `complete` before writing its completion record (lines 130–132). Therefore this historical run's completion metadata is internally inconsistent with the current writer contract. Treat the artifacts as present, but do not use the run as the authoritative record for a new official training approval without resolving its provenance outside this audit.

### Other models are separate

- `public/phrase-model/labels.json` contains five labels; it is not the seven-class phrase training vocabulary and must not be substituted for this pipeline.
- `public/model/labels.json` is the static alphabet model vocabulary; it is unrelated to GRU/LSTM phrase training.
- `research/temporal/` has a separate GRU/LSTM experiment implementation and a separate `bdsl-temporal-v1` preprocessing contract. Its generated `synthetic-smoke-*` checkpoints are mechanics tests, not real-recording phrase models. Do not mix its checkpoints/configuration with phrase-v3.

## 3. Colab and prior-training evidence

No `.ipynb` notebooks were found in the application repository or the containing `video-conference` project workspace, and no Colab notebook path is referenced by the seven-class phrase CLI. The repository has TensorFlow.js model JSON/weights and run metadata, not a Colab `.h5`/`.keras` checkpoint set. The historical `run-v1` stores Node and TensorFlow.js runtime metadata. The exact in-repository config was recovered and cross-checked in the implementation plus four saved artifacts: `research/phrase/train.ts` `DEFAULT_CONFIG`, `dataset/reports/phrase-v3-config.local.json`, `dataset/exports/phrase-v3/prepared-v1/training-config.json`, `dataset/exports/phrase-v3/run-v1/run.json`, and `dataset/exports/phrase-v3/run-v1/lstm/training-config.json`. All record seed 42, units 16, dropout 0.2, learning rate 0.001, batch 8, maximum 60 epochs, patience 8, minDelta 0.0001, class weights on, augmentation off, and candidates baseline/GRU/LSTM.

Accordingly, this workspace can establish the current in-repository architecture/configuration and the existence of prior run artifacts. It cannot establish the original Colab layer definitions, framework version, optimizer settings, callback behavior, preprocessing implementation, checkpoint provenance, or whether those notebooks used precisely this label order. Obtain the original notebook/exported config if exact Colab reproduction is a requirement.

## 4. Dataset audit

### Sources and raw counts

There are six JSON bundles directly under `dataset/phrase-training/` (130 occurrences) and nine under `dataset/phrase-training/phrase-training-v2/` (219 occurrences). These folder/name cohorts are reported as observed; folder naming alone does not establish a formal old/new approval boundary.

| Observed source cohort | Raw occurrences by label index 0–6 | Total |
|---|---:|---:|
| `dataset/phrase-training/` | `[29,17,17,22,22,17,6]` | 130 |
| `dataset/phrase-training/phrase-training-v2/` | `[40,32,30,36,34,25,22]` | 219 |
| Combined raw occurrences | `[69,49,47,58,56,42,28]` | 349 |

The fixed label order in `dataset/manifests/phrase-v3-vocabulary.json` and `src/@modules/research/phrase-training/vocabulary.ts` is:

| Index | Label ID | Phrase |
|---:|---|---|
| 0 | `hello` | হ্যালো |
| 1 | `good_morning` | শুভ সকাল |
| 2 | `good_night` | শুভরাত্রি |
| 3 | `how_are_you` | আপনি কেমন আছেন? |
| 4 | `i_am_fine` | আমি ভালো আছি |
| 5 | `good_afternoon` | শুভ অপরাহ্ণ |
| 6 | `unknown` | অচেনা বা অসমর্থিত ইশারা |

The vocabulary module asserts seven entries and this exact ID order (`src/@modules/research/phrase-training/vocabulary.ts:1–6`). It is provisional, not a fully reviewed production vocabulary.

### Structural and quality findings

The read-only `auditDataset()` function from `scripts/phrase-audit.mts` was imported and called in memory; its CLI file-writing path was not run. Results:

- 15/15 bundles passed envelope validation; all 349/349 sample occurrences passed the strict sample validator; zero exclusions or malformed samples.
- All bundles identify schema version 1, `bdsl-phrase-training`, preprocessing `phrase-frame-index-v1`, vocabulary `bdsl-phrase-v3-pilot-v1`, and `[32,128]` values. Every sample's feature matrix is `[32,128]`; observed raw frame counts range from 53 to 89.
- `validatePhraseSample()` recomputes the features from raw frames and checks equality with stored `values` (`src/@modules/research/phrase-training/dataset.ts`, `validatePhraseSample`). Thus the current samples are consistent with the same preprocessing implementation, not merely similarly shaped arrays.
- The audit found 349 individually valid occurrences, 328 unique IDs and 328 unique feature sequences. There are 21 repeated-ID/exact-feature groups, all represented as conflicts requiring the already approved attribution resolution. There were no label-conflict groups. A single quality-warning recording exists; no row identity or participant recording content is reproduced here.
- The prepared/frozen release has 328 samples with class totals `[66,46,44,55,53,39,25]`. Its current partition counts are train 218, validation 62, test 48. This matches resolving the 21 duplicated attribution copies from 349 occurrences.
- The raw corpus audit returns `blocked` while those source-level conflict groups remain in the raw files. The freeze/prepared artifacts bind the separately approved resolution; this audit did not apply any source edits or resolutions.
- Exact matching does not exclude near-duplicates. The previously reviewed near-duplicate pair remains a data-quality caveat; both are retained in the approved dataset. No video or image recording was inspected.

The source bundle participants currently represented are pseudonymous P001, P002, P003, P004 and P005. Dataset audit counts by participant are already captured by the approved signer split; the split is the relevant boundary for leakage prevention.

## 5. Preprocessing and model compatibility

The active seven-class phrase pipeline uses `phrase-frame-index-v1` (`src/@modules/phrase-recognition/preprocess.ts:80–147`):

- Captured frames are resampled at 32 equally spaced **frame-index** positions, with interpolation constrained by hand visibility and a 250 ms maximum adjacent gap.
- A shared wrist-derived origin and one clip-wide scale normalize both hands together.
- Each hand occupies 63 coordinate features plus its presence mask. The actual trained order is Right coordinates at `0–62`, Left coordinates at `63–125`, Right mask at `126`, Left mask at `127` (`preprocess.ts:125–139`; metadata corrected in `research/phrase/train.ts:122`).
- Stored vectors are finite float32 and validated as `[32,128]` by `validatePhraseFeatures()` (`preprocess.ts:149–169`).

The data capture validator requires the known preprocessing/vocabulary versions and checks raw frames, handedness/orientation metadata, sample labels and derived features (`src/@modules/research/phrase-training/dataset.ts`). The same source files passed this validator in the audit. Therefore current frozen Prepared-v2 samples are input-compatible with both the current GRU and LSTM.

The separate `research/temporal` contract orders Left before Right (`research/temporal/README.md:51–68`). It is not the phrase-v3 feature ordering. Copying temporal preprocessing/config into the phrase training pipeline would silently change the model contract and is not recommended.

## 6. Split and leakage protection

The approved Prepared-v2 split manifest assigns whole participants:

- **Train:** P001, P002 and P005 — 218 samples; per class `[38,33,28,39,37,28,15]`.
- **Validation:** P004 — 62 samples; per class `[10,7,10,10,10,5,10]`.
- **Held-out test:** P003 — 48 samples; per class `[18,6,6,6,6,6,0]`.

Every participant/session remains in one partition. Seven labels occur in train and validation. Test contains no Unknown samples; do not move samples from another signer to “fill” that test class or claim independent Unknown test performance.

The approved training boundary is now the dedicated train/validation view, not the full Prepared-v2 JSON. `research/phrase/view.ts:createTrainValidationView()` reads and validates the original Prepared-v2, which contains test data, while producing a view without its test partition (`view.ts:84–90`; `research/phrase/SECURITY.md:3–5`). This preparation operation is **not** zero-test-byte-access. After it exists, Phase 6 reads only the hash-verified train/validation view; `trainAuthorizedView()` calls `readTrainValidationView()` and passes only `view.groups.train` and `.validation` into fit (`research/phrase/train.ts:84–106`).

## 7. Retraining configuration and authorization readiness

The architecture and input dimensions are compatible, but actual new training is not currently authorized or operationally ready:

1. No production Phase 6 approval artifact was found. External public-key registry provisioning was not independently verified; the verifier requires an externally pinned registry and no environment values were inspected.
2. No production train/validation view exists. Creating it is a separate controlled preparation action and reads the original Prepared-v2, including test bytes.
3. Phase 6 `trainAuthorizedView()` requires that view, the frozen configuration identity and a valid Phase 6 approval (`research/phrase/train.ts:84–96`). The README explicitly says Colab is outside the trust boundary and must not receive private signing keys or protected test data (`research/phrase/SECURITY.md:25–27`).
4. The original Colab notebooks are unavailable in the project workspace, so historical equality is unverified. The owner has designated the recovered frozen in-repository phrase-v3 configuration as the intended protocol; exact Colab reproduction is not required.
5. The existing `run-v1` metadata discrepancy should be documented and its historical provenance treated cautiously; do not overwrite it.
6. The approved seven-class vocabulary remains provisional. Confirm class definitions and sample labels with the project owner/reviewer before treating results as thesis-final.
7. Independent Unknown rejection performance is unavailable because the held-out signer contributes zero Unknown examples.

The signed Phase 6 training approval is separate from Phase 7 held-out evaluation authorization. Training approval alone must never be treated as permission to evaluate the test partition (`research/phrase/SECURITY.md:3–5`).

## 8. Readiness decisions

| Model | Architecture/data compatibility | Scratch-retraining readiness now |
|---|---|---|
| **GRU** | Compatible with frozen `[32,128]` phrase features and seven-label order; existing GRU candidate artifact is present. | **NO-GO now.** The recovered frozen config is the approved intended protocol; remaining gates are implementation identity, trusted registry/key authority, train/validation view, and signed Phase 6 approval with a new output run ID. |
| **LSTM** | Compatible with the same features and vocabulary; existing LSTM candidate is present and was selected in historical run metadata. | **NO-GO now.** Same blockers as GRU. Historical selection does not establish it is the best model on the expanded 328-recording dataset. |

These NO-GO decisions concern starting a new official training run now. They do **not** mean the current architecture needs redesign or that the two models are shape-incompatible. Both can be retrained from scratch using the verified frozen training view once the listed requirements and separate approvals are satisfied.

## 9. Recommended next steps

1. Use the recovered frozen phrase-v3 configuration as the intended protocol, as selected by the owner. Do not claim exact historical Colab equivalence.
2. Resolve the `run-v1` status/completion provenance discrepancy for historical reporting without modifying its artifacts.
3. Complete the separately reviewed production key registry/pin setup and generate the approved train/validation-only view; verify its hashes and partition counts before signing.
4. Have the owner approve a fresh Phase 6 authorization bound to the exact view, config, implementation identity and new run ID. Do not reuse `run-v1` or overwrite checkpoints.
5. Train GRU and LSTM from scratch in separate new run artifacts, select solely on validation performance, and report any class imbalance/overfitting.
6. Obtain a separate Phase 7 authorization before opening test features/labels. Report Unknown held-out metrics as unavailable, and plan an independent Unknown test collection only under a new reviewed signer-disjoint protocol.

## 10. Files and commands inspected

Inspected source/configuration and metadata included:

- `research/phrase/train.ts`, `research/phrase/data.ts`, `research/phrase/view.ts`, `research/phrase/cli.mts`, `research/phrase/SECURITY.md`
- `src/@modules/phrase-recognition/preprocess.ts`
- `src/@modules/research/phrase-training/dataset.ts`, `src/@modules/research/phrase-training/vocabulary.ts`
- `research/temporal/model.ts`, `research/temporal/config.ts`, `research/temporal/README.md`
- `dataset/phrase-training/**/*.json` (structure/metadata and strict validation only)
- Approved Phase 3 source/resolution/split manifests and Prepared-v1/Prepared-v2 metadata
- `dataset/exports/phrase-v3/run-v1/` file inventory, run/config/training/selection/completion metadata
- `package.json`, public model label maps, and repository notebook/checkpoint inventory

The exported `auditDataset()` function was executed in memory using `node --experimental-strip-types`; no report-writing CLI was run. No training, test evaluation, export, dataset preparation, key generation, view generation or model loading occurred. No source JSON content, participant recording contents or model weights were printed. The existing working-tree changes were preserved; the only intended file change from the audit is this report.

## 11. Phase 1 continuation: production artifact lookup

Read-only filesystem checks on 2026-12-12 confirmed:

- `dataset/exports/phrase-v3/approvals/` is **absent**. This is the only accepted approval-file root in `research/phrase/authorization.ts:79–89`; `verifyApprovalFile()` rejects approval paths outside it.
- No signed Phase 6 approval file was found under `dataset/exports/phrase-v3/`.
- `dataset/exports/phrase-v3/train-validation-view-v1/` and `dataset/exports/phrase-v3/prepared-v2/view/` are **absent**, and no train/validation view directory or view manifest exists under the phrase-v3 export tree. The CLI's `view` command has not produced a view artifact.
- `dataset/reports/phrase-v3-training-authorization.local.json` **does exist**, but its fields are a legacy local approval memo (`approvedAt`, `approvedBy`, hashes and verification flags). It has no signature envelope, approval domain, key ID or nonce, so it is not a Phase 6 signed approval and cannot satisfy the current verifier.
- The verifier requires `PHRASE_APPROVAL_KEYRING` and `PHRASE_APPROVAL_KEYRING_SHA256` to load an externally pinned public registry (`authorization.ts:87–89`). A later presence-only check found both variables unset in the current process and no assignments in the repository `.env*` files; secret values were not displayed. This does not establish the configuration of any separate production host. There is no Phase 6 approval file in the required approval directory and no view to bind it to.
- A filename search found **zero `.ipynb` notebooks** in the application repository or containing project workspace. The in-repository GRU/LSTM config is nevertheless recoverable from the implementation and four saved artifacts listed above. It cannot establish the settings from a missing external Colab notebook.

**Updated decision:** the recovered configuration is selected as the intended protocol; exact original Colab equivalence is unverified and not required. The production Phase 6 approval and train/validation view are definitively missing from the required project locations, so official GRU and LSTM scratch retraining remain **NO-GO**. No approval, view, key, ledger, model or dataset artifact was created during this continuation.

## 12. Final Phase 1 blocker investigation

This read-only continuation inspected the approval schema/verifier, view generator/reader, signer documentation, and only the Prepared-v2 freeze and manifest metadata needed to compare the frozen identities. It did not open `prepared-v2/prepared.json`, access the test rows, or create any artifact.

### Exact Phase 6 signed approval requirements

The payload must have exactly the following fields (unknown fields are rejected), as defined by `research/phrase/approval-schema.ts:4–10, 75–89`:

| Field | Required value / meaning |
|---|---|
| `schema` | `bdsl-phrase-approval/v1` |
| `domain` | `BDSL-PHRASE-PHASE6-TRAINING` |
| `approvalId` | 1–128 character constrained identifier |
| `keyId` | registered, fingerprint-derived Ed25519 key ID |
| `issuedAt`, `expiresAt` | canonical UTC timestamps; expiry after issue and no more than seven days later |
| `nonce` | canonical base64url encoding of 32 random bytes |
| `operation` | `train` |
| `freeze` | exactly `{ path, sha256 }`; path is `dataset/exports/phrase-v3/prepared-v2/freeze.json`, with the approved freeze byte hash |
| `trainValidationView` | exactly `{ path, manifestSha256, contentSha256 }`, binding the produced view location and both artifact hashes |
| `trainingConfigSha256` | the exact frozen configuration identity |
| `trainingImplementationSha256` | the current implementation identity expected by the training entry point |
| `outputRunId` | the new, exclusive run directory identifier |

The envelope is exactly `{ payload, signature }`. It must be canonical JSON with no trailing newline; the signature is canonical base64 for a 64-byte Ed25519 signature over `BDSL-PHRASE-AUTH\0v1\0` plus canonicalized payload JSON (`approval-schema.ts:3, 91–97`; `authorization.ts:38–54`). The approval must be a regular non-symlink file no larger than 64 KiB under `dataset/exports/phrase-v3/approvals/`; the directory and file must have private permissions (`authorization.ts:79–90`). The registered key must be valid at issue time, unrevoked at verification time, have a Phase 6-only domain role, and have an SPKI fingerprint matching `keyId` (`approval-schema.ts:100–113`; `authorization.ts:38–53`). The nonce is atomically consumed once and is not reusable.

The Phase 6 approval does not grant Phase 7 access. Phase 7 has a distinct domain, payload scope, key role, nonce consumption and verifier call; it separately binds the selected model and evaluation identity.

### Trusted registry, key custody, and issuer authority

The verifier accepts only a trusted registry whose canonical JSON bytes match an externally supplied SHA-256 pin. `PHRASE_APPROVAL_KEYRING` must point to a regular file **outside** the application workspace, and `PHRASE_APPROVAL_KEYRING_SHA256` must pin its exact bytes (`research/phrase/authorization.ts:65–76, 87–89`). The registry schema is `bdsl-phrase-trusted-keys/v1`; each key entry contains `keyId`, canonical padded-base64 Ed25519 SPKI, exactly one allowed domain, `notBefore` and `notAfter`; revocations contain `keyId`, `effectiveAt` and `reason` (`approval-schema.ts:21–24, 100–113`). The public key ID is `ed25519-sha256-` plus the SHA-256 digest of canonical DER SPKI (`approval-schema.ts:59–72`).

No production registry file or registry path was identified in the project workspace. The verifier variables were unset in the current process and absent from repository `.env*` files; no values were displayed. A separately configured external host cannot be ruled out, and its registry remains unverified. The offline signer documents environment variables `BDSL_SIGNER_APPLICATION_ROOT`, `BDSL_SIGNER_ENCRYPTED_PRIVATE_KEY`, `BDSL_SIGNER_PUBLIC_REGISTRY`, and `BDSL_SIGNER_PUBLIC_REGISTRY_SHA256`, and requires an encrypted PKCS#8 private key outside the app checkout (`offline-bdsl-phrase-signer/README.md:3–7`; `src/cli.mts:27–48`). No production signing key or approval was found or generated.

The software does **not** identify a named human approver, owner account, organizational role, or approval workflow. Cryptographic issuing authority is whoever controls the encrypted Phase 6 private key whose public key appears in the externally pinned registry with the Phase 6-only role. Registry/pin bootstrap is the root trust decision and is documented as requiring independent review, but the actual custodian and human approval policy remain unspecified. Do not infer that the offline signer itself or any particular person is authorized.

### Exact train/validation view requirements

`createTrainValidationView()` in `research/phrase/view.ts:84–126` requires and verifies:

1. The frozen `dataset/exports/phrase-v3/prepared-v2/freeze.json` and original `prepared.json`, with the approved freeze byte SHA-256, prepared byte SHA-256 and canonical prepared hash.
2. Freeze provenance binding the exact approved source-manifest hash; Phase 3 resolution and split paths/hashes; frozen vocabulary canonical hash; preprocessing source hash/version; frozen training-config canonical hash; and historical training-source hash (`view.ts:86–98`).
3. The exact preprocessing contract `[32,128]`, Right-first order `right.xyz[63], left.xyz[63], right.present, left.present`, `phrase-frame-index-v1`, and the fixed seven-label vocabulary.
4. Prepared data with the approved signer-disjoint split and all seven classes in training. The generator validates the whole original prepared object, selects only `train` and `validation`, and writes a train/validation-only `view.json` plus `manifest.json`; the manifest records source hashes, partition counts/hashes, configuration/preprocessing identities, `testPartitionIncluded:false` and `testBytesAccessedDuringGeneration:true` (`view.ts:90–125`). It checks the approved resolution/split paths and hashes from the freeze metadata against hardcoded identities; it does not reopen those external manifests during view generation (`view.ts:88, 110–120`). Generation reads Prepared-v2 bytes containing test data. It is a separate controlled preparation operation, not zero-test-byte-access.
5. A new private output directory under `dataset/exports/phrase-v3`, exclusive creation, and later successful read-back via `readTrainValidationView()` (`view.ts:108–125, 129–148`). The training reader requires both view files, exact schemas/serialization, valid path and file identities, correct hashes, split coverage and matching source freeze.

The Phase 6 payload must then bind the resulting relative view path, `manifest.json` byte hash and `view.json` byte hash, as well as freeze, config, implementation and run ID. `trainAuthorizedView()` checks those exact values before consuming the nonce or fitting (`research/phrase/train.ts:84–106`).

### Can the frozen dataset satisfy the view contract?

**Yes, based on the frozen manifest identities already verified and rechecked here.** The freeze declares Prepared-v2 as frozen and records the approved prepared/source/resolution/split hashes, seven-label vocabulary, preprocessing source, `[32,128]` Right-first feature order, and the same training-config canonical hash hardcoded by the view implementation. The class coverage in the freeze manifest is train `[38,33,28,39,37,28,15]`, validation `[10,7,10,10,10,5,10]`, and test `[18,6,6,6,6,6,0]`. The train and validation partitions cover all seven classes and are signer-disjoint under the approved split. The generator's expected identities match the freeze metadata.

This establishes input sufficiency, not that a view already exists: both `dataset/exports/phrase-v3/approvals/` and any train/validation view directory remain absent. This investigation did not reread/hash `prepared.json`; its exact byte/canonical hashes and validation were verified in the earlier audit, and the freeze currently binds them. The view generator itself will reread and validate that entire file when a separately authorized generation occurs.

### Recovered configurations and architecture choice

The recovered settings can be used without changing either recurrent architecture: the GRU and LSTM branches remain `Masking → GRU(16)` or `Masking → LSTM(16)`, followed by shared dropout/dense/7-way softmax layers (`research/phrase/train.ts:20–33`). However, the frozen `DEFAULT_CONFIG.architectures` contains `baseline`, `gru`, and `lstm`; `trainAuthorizedView()` trains every listed candidate (`train.ts:14, 100–108`). Therefore the current approved config runs all three, including the baseline. Restricting the run to GRU and LSTM only would change the frozen config hash and require a separately reviewed config/view/approval binding; it cannot be done as an unapproved CLI override. It does not require changing the GRU or LSTM layer definitions.

At the time of the original blocker investigation, `TRAINING_IMPLEMENTATION_FILES` listed `authorization.ts` but omitted `research/phrase/approval-schema.ts` (`research/phrase/train.ts:82`), leaving approval-schema validation outside the implementation hash. This was corrected and tested in Section 15. The current identity recorded there includes the schema module; any later source change requires recalculating the identity before signing.

### Minimum actions needed to unblock official retraining

1. **Resolved by owner:** use the recovered frozen config as-is (baseline + GRU + LSTM); do not change candidate scope. No recurrent architecture change is needed.
2. **Completed in Section 15:** include `approval-schema.ts`, run the security suite, and derive the corrected implementation hash.
3. Designate the human Phase 6 approver/key custodian and independently review/bootstrap the external canonical public registry and its out-of-workspace SHA-256 pin. Use a dedicated Phase 6 key; keep its private key on the offline signer only. The current repository does not establish who holds this authority.
4. In a separately authorized data-preparation operation, generate the versioned train/validation view from the existing frozen Prepared-v2, review its manifest and hashes, and acknowledge that generation reads the original file containing test data.
5. Only after the exact view, selected config and implementation hash are fixed, have the designated authorized signer issue a short-lived Phase 6 approval bound to those hashes and one new output run ID. Store it under the private approvals directory with restrictive permissions. Phase 7 remains separately authorized.

At the time of the earlier investigation, none of these actions had been performed. As of the Section 15 update, the identity correction is complete; the approval directory and train/validation view remain absent. No public registry/bootstrap artifact was located in the workspace; external provisioning remains unverified.

### Updated model decisions

| Model | Compatibility | Official scratch retraining decision |
|---|---|---|
| **GRU** | **GO**: frozen data shape, vocabulary, feature order and recovered GRU configuration are compatible; no GRU architecture change is needed. | **NO-GO** until the Phase 6 approval and view exist and key custody/registry bootstrap is independently established. The implementation identity correction is complete. |
| **LSTM** | **GO**: same frozen data contract and compatible recovered LSTM configuration; no LSTM architecture change is needed. | **NO-GO** for the same remaining blockers as GRU. |

Original Colab equivalence remains unknown because the notebooks are absent, but the owner has chosen the recovered in-repository config and does not require historical equivalence. No view, approval, registry, key or nonce ledger was created, and no model training/evaluation occurred during this investigation.

## Final recommendation

**Architecture/data compatibility:** GO for both the current GRU and LSTM using the approved frozen phrase-v3 contract.  
**Official GRU scratch retraining now:** **NO-GO**.  
**Official LSTM scratch retraining now:** **NO-GO**.

The remaining blockers are the absent signed Phase 6 approval, absent train/validation-only view, and unverified human/key authority and external registry bootstrap. The `approval-schema.ts` implementation-identity omission has been corrected as recorded in Section 15. The required verifier variables are not configured in the inspected process/repository env files; external host registry/bootstrap status remains unknown. Original Colab configuration equivalence remains unverified but is not required under the owner’s recorded protocol decision. No model was trained during this audit.

## 13. Final Phase 1 closure checklist

This section records remaining gates and their owners, including the implementation-identity correction completed and verified in Section 15. It does not authorize any further operation. Previously completed model/data compatibility investigations are not repeated here.

| Blocker / requirement | Exact minimum legitimate action | Responsible party | Owner authorization needed? | Current status |
|---|---|---|---|---|
| Candidate scope | Owner decision recorded below: preserve all frozen candidates (`baseline`, `gru`, `lstm`); no candidate exclusion or config change is authorized. | Project owner; ML maintainer binds this scope in the approval | Decision supplied; Phase 6 run still needs its independent signed approval | **Resolved:** all three frozen candidates remain in scope. |
| Approval implementation identity | Add `research/phrase/approval-schema.ts` to `TRAINING_IMPLEMENTATION_FILES`; review the diff, rerun security checks, and compute the resulting identity. Do not sign against the prior incomplete identity. | Project owner authorized this scoped correction; ML/security maintainer implements and reviews | **Authorization supplied and action completed; any subsequent source change requires a new identity** | **Resolved in Section 15:** security tests pass; corrected hash is recorded there. |
| Signing authority and custody | The project owner must designate the human Phase 6 approver and key custodian, define who may approve a run, and arrange independent identity/role review. The signer software does not establish a person’s authority. | Project owner / organization’s designated security authority | **Yes** | Missing governance decision. |
| External trusted registry | In the separate trusted environment, provision the Phase 6-only public key entry in the canonical registry, verify its fingerprint-derived key ID and domain, independently calculate the registry SHA-256, and configure the verifier’s registry path and matching pin outside the application workspace. Keep the private key offline. Presence-only checks found both verifier variables unset in this process and no assignments in repository `.env*` files; separate host configuration was not inspected. | Designated key custodian prepares; independent reviewer verifies; authorized operator configures host | **Yes**, including explicit approval of the trust root and host configuration | Not configured in inspected process/repository env files; external status unknown; no in-workspace registry/bootstrap artifact found. |
| Train/validation view | After separate authorization for this preparation operation, run the existing generator against frozen Prepared-v2, review the resulting view and sidecar manifest, and verify their identities. Generation reads the original Prepared-v2 file containing test data; the resulting Phase 6 view contains only train and validation. | Dataset custodian / ML maintainer; owner reviews output | **Yes** | Required and absent. Frozen manifest metadata indicates the source dataset satisfies the generator’s contract; this is not proof that the view exists. |
| Phase 6 approval | After the above identities and run scope are fixed, the designated Phase 6 authority signs the exact strict-schema payload binding the freeze, view manifest/content, config, corrected implementation identity, expiry, fresh one-time nonce, and exclusive output run ID. Install the envelope in the private approved directory and verify it through the production verifier. | Designated Phase 6 signer/key custodian; independent reviewer checks payload and registry pin | **Yes**; only the designated authority may sign | Required and absent. The legacy unsigned local memo is not a substitute. |
| Training protocol | Use the recovered, frozen in-repository configuration. Historical Colab equivalence is explicitly not required and must not be claimed. | Project owner selects protocol; ML maintainer verifies hash against freeze/view | Owner decision supplied; no config change authorized | **Resolved for this experiment:** recovered frozen configuration is the protocol. |

### Phase 1 completion criteria

The owner has now recorded the intended scope and protocol: preserve `baseline`, `gru`, and `lstm`; use the recovered in-repository frozen configuration; historical Colab equivalence is not required. The compatibility conclusion remains that both recurrent architectures fit the frozen seven-class `[32,128]` contract without changing their layer definitions.

**Owner decisions now resolved:**

- Preserve all frozen phrase-model candidates: baseline, GRU, and LSTM. Baseline is not excluded.
- Use the recovered in-repository frozen training configuration; exact historical Colab equivalence is not an objective.
- Keep the 36-class static alphabet system completely untouched.

**Formal authorization and operational gates still required:**

- **Completed in this request:** the narrowly scoped source correction adds `research/phrase/approval-schema.ts` to the implementation identity; its diff was reviewed, the security suite passed, and the corrected hash is in Section 15. Any later code edit requires recomputing the hash.
- Designate the human Phase 6 approver/key custodian and authorize independently reviewed external registry bootstrap and host pin configuration. Do not put private keys in this repository or runtime host.
- Separately authorize generation of the train/validation-only view from frozen Prepared-v2, then review the resulting sidecar and hashes. Generation reads the original file containing test data; the view must contain only train and validation.
- After scope and identities are fixed, authorize the designated Phase 6 signer to issue the strict signed approval bound to the exact view, freeze, config, corrected implementation identity, expiry, fresh nonce, and exclusive output run ID. This does not authorize Phase 7 evaluation.
- Training itself remains gated by successful verification of all the above. No verification bypass or use of the unsigned legacy memo is allowed.

**What Codex safely completed in this request:** the specifically scoped implementation-identity correction, read-only checks, security tests, and report update. No remaining operational blocker can be cleared without further owner/external authority: view generation creates a protected data artifact; registry setup establishes a trust root; and only the designated human authority may sign. Those actions were not performed.

Phase 1 closure does **not** create permission to prepare data, provision signing keys, issue an approval, or train. Before any official Phase 6 run, the corrected source identity must be final and reviewed; reviewed external registry/key custody, a generated and verified train/validation-only view, and a valid signed Phase 6 approval must all exist. Each operational action requires its own explicit authorization where it creates protected artifacts, establishes trust, or consumes approval. Phase 7 test evaluation remains a separate authorization and is not included.

**Final readiness:** GRU — **NO-GO for official scratch retraining until all Phase 6 prerequisites above are completed**. LSTM — **NO-GO for official scratch retraining for the same reasons**. For both, architecture/data compatibility is GO; this is not training authorization. No blocker requiring external authority was acted on in this read-only closure review.

**Phase 1 status:** the owner’s candidate-scope and training-protocol decisions are resolved. The blocker investigation is complete, but operational Phase 6 readiness is **NOT COMPLETE** until trusted registry/key setup, train/validation view, and signed Phase 6 approval are completed and verified. The implementation-identity correction is recorded in Section 15. No Phase 2 work has started.

## 14. Meaning of the frozen `baseline` candidate

The word `baseline` in `research/phrase/train.ts` refers to a **separate lightweight candidate architecture inside the seven-class phrase-training experiment**, not the 36-class static alphabet recognizer and not merely a label for the training configuration.

- **Architecture:** `buildModel("baseline", ...)` applies global average pooling across the 32 time steps of `[32,128]` phrase features, then a seven-unit softmax dense output (`research/phrase/train.ts:20–33`). Unlike the GRU and LSTM candidates, this branch has no recurrent layer, masking layer, dropout, or hidden dense layer. The final dense layer and optimizer/loss contract are shared.
- **Data and labels:** baseline uses the same frozen phrase train/validation view as GRU and LSTM, with the same seven-class vocabulary (`src/@modules/research/phrase-training/vocabulary.ts`; `dataset/manifests/phrase-v3-vocabulary.json`) and `[32,128]` phrase preprocessing contract. These are the phrase labels (hello, good morning, good night, how are you, I am fine, good afternoon, unknown), not alphabet characters. The training entry point loops through every architecture in the frozen config against the same `view.groups.train` and `.validation` (`train.ts:84–107`).
- **Phrase checkpoints:** the existing `dataset/exports/phrase-v3/run-v1/` has distinct `baseline/`, `gru/`, and `lstm/` model artifacts and training records. Its saved run config includes all three candidates, and its selection record compares them. These are phrase-model artifacts; they are separate from the static alphabet model assets.
- **36-class static alphabet system:** this is independently implemented by `src/@modules/sign-recognition/static-engine.ts` and `diagnostics.ts`: one hand is converted to 63 features and the model must output 36 classes. It loads `/model/model.json` and `/model/labels.json`; those labels are 36 Bengali alphabet classes. The phrase baseline does not consume that dataset, preprocessing, label map, or checkpoint.

**Answers:** (1) No, phrase `baseline` is not the 36-class alphabet recognition system. (2) It is a distinct pooling-based seven-class phrase candidate architecture, not a reference-only setting. (3) It uses the same frozen phrase dataset/view, seven phrase labels and 32×128 preprocessing as the recurrent candidates; its run-v1 baseline checkpoint is under `dataset/exports/phrase-v3/run-v1/baseline/`. (4) GRU and LSTM are separate architecture branches and checkpoints, trained on the same phrase data; neither depends on baseline at model or dataset level. (5) Excluding baseline from a future, separately approved phrase experiment would not change the existing 36-alphabet model, its dataset, labels, preprocessing, or checkpoint. It would change the frozen phrase candidate set, config hash and model-selection comparison. The current frozen config includes baseline, so it cannot be silently excluded; doing so requires a reviewed config/provenance change and matching view/approval identities.

**Owner decision (2026-12-12):** preserve the frozen three-candidate phrase experiment—baseline, GRU, LSTM—and use the recovered in-repository frozen configuration. Baseline remains because it is part of the phrase-model comparison, not because of the alphabet recognizer. Historical Google Colab equivalence is not required. The static 36-class alphabet system, its labels, preprocessing, datasets, and checkpoints must remain completely untouched.

**Recommendation:** proceed only after the formal Phase 6 authorization items listed in Section 13 are independently completed and verified. Do not alter the frozen candidate list or bypass its hash binding. At the time of that baseline investigation no code was changed; the later authorized identity correction and verification are recorded in Section 15. No model weights, datasets, checkpoints, or training/evaluation were touched.

## 15. Urgent Phase 1 operational closure update

### Completed safely in this request

- Added `research/phrase/approval-schema.ts` to `TRAINING_IMPLEMENTATION_FILES` in `research/phrase/train.ts`. This binds the shared strict payload/key-registry validator into the implementation identity; no signature, expiry, revocation, nonce, registry-pin, or approval check was weakened. The edit was limited to that implementation-file list entry; existing training code, frozen config, model architectures, preprocessing, datasets, checkpoints, and the static alphabet system were not changed by this correction.
- Ran `npm run phrase:train -- training-identity` read-only after the correction. The frozen config hash remains `322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5`; it still contains `baseline`, `gru`, and `lstm`. The corrected `trainingImplementationSha256` is `2c992f5000e7d2346548f1a87f0375254570fc49e4f81122000abf398fc527b3`. Any future Phase 6 approval must bind this exact identity, after final source review; any source change invalidates it.
- `npm run test:phrase-security` passed all four security test files. The entry-point tests use temporary fixtures and reject before fitting/evaluation; no production training or held-out evaluation was invoked. `git diff --check` passed.
- Rechecked byte hashes: Prepared-v2 freeze `9440cbfa43614df162aed35b973aa92f3a155ce6a0ce108780e9d46c8271bf43`; prepared manifest `3513f79700901061a75b8bb5657734cd905aae76c06c7a5df1620440ee365e76`; Phase 3 resolution `58064a4faf597b00f5d49b1c5d01d67b90fddd9e6b81c61efc18891ecb540cfe`; Phase 3 split `0438fc8b4d08cc07f3393d7302adfbfb62051c97f7c3332bdca91cd6d2fa2da6`. `prepared.json` is present; its content was not reread in this closure step. No approval directory or train/validation view exists.

### Registry and signer status

The verifier requires `PHRASE_APPROVAL_KEYRING` and `PHRASE_APPROVAL_KEYRING_SHA256`. Both were unset in this process and no assignments were found in repository `.env*` files. This proves no registry is configured in the inspected local environment; it does not prove whether a separate production host has one. No external registry/pin or designated human signer was supplied or verified. The application code cannot name the person authorized to approve; the project owner must designate a human custodian/approver, then an independent reviewer must verify the Phase 6-only public-key role, fingerprint-derived `keyId`, canonical registry bytes, and separately communicated SHA-256 pin. The private key must remain on the offline signing workstation. No key or registry was created or provisioned.

### Exact remaining actions, authority, and inputs

1. **Owner / security authority:** name the human Phase 6 approver and key custodian; approve the registry trust-root/bootstrap and identify the controlled local verifier host. If an existing external registry is claimed, provide its protected path and independently communicated pin through the secure operational channel; do not paste private material into this repository or chat. A second reviewer checks the registry and pin. The offline signer requires its protected environment values `BDSL_SIGNER_APPLICATION_ROOT`, `BDSL_SIGNER_ENCRYPTED_PRIVATE_KEY`, `BDSL_SIGNER_PUBLIC_REGISTRY`, and `BDSL_SIGNER_PUBLIC_REGISTRY_SHA256`; the application verifier requires the two `PHRASE_APPROVAL_KEYRING*` values. The inspected local values are unset; production values remain external/unverified.
2. **Owner authorizes view creation; dataset operator executes and owner reviews:** after authorization, choose a new, absent, private output directory (for example `dataset/exports/phrase-v3/train-validation-view-v2`) and run `npm run phrase:train -- view dataset/exports/phrase-v3/train-validation-view-v2`. This command reads and validates the full frozen Prepared-v2 JSON, including test bytes, then emits only train and validation groups plus a manifest marking `testPartitionIncluded:false` and `testBytesAccessedDuringGeneration:true`. It must not be described as zero-test-byte-access. Review the resulting counts, source identities, and `view.json`/`manifest.json` hashes. Existing paths are never to be overwritten; pick a new versioned output if the example exists at execution time.
3. **Designated signer, only after the previous gates and owner authorization:** prepare a strict Phase 6 payload with exactly the fields in Section 12: schema/domain, unique approval ID, fingerprint key ID, issue/expiry (maximum seven-day validity), fresh 32-byte random nonce, operation `train`, approved freeze path/hash, new view path and manifest/content hashes, frozen config hash, corrected implementation hash above, and a new exclusive output run ID. The named approver must review those values against the chosen all-three-candidate scope and sign with the registered Phase 6-only key offline. The documented signer invocation is `node --experimental-strip-types src/cli.mts <absolute-payload.json> <absolute-new-approval-output.json>` from the separate signer checkout, with its protected environment configured and interactive hidden passphrase. It is not safe to execute until a real authorized key, reviewed registry/pin, approved payload, and owner authorization exist. Install the resulting envelope only in the private application approvals directory, then verify it via the normal verifier. Never substitute the legacy unsigned memo.
4. **Phase 6 training remains a separate later authorization/action:** a valid Phase 6 approval only permits the bound all-three-candidate training run on the verified train/validation view. It does not authorize Phase 7 test evaluation. Do not train in this task.

### Final readiness

**GRU: NO-GO for training now. LSTM: NO-GO for training now.** Architecture/config compatibility is established, and the implementation identity omission is corrected and tested. Official Phase 6 readiness is still **NOT COMPLETE** because signer/key custody and trusted registry/pin are unverified, the train/validation view is absent, and no valid signed approval exists. The owner’s candidate scope and recovered-config decision are resolved. Historical Colab equivalence remains unnecessary. Phase 1 blocker investigation is complete, but Phase 1 operational closure criteria are **not satisfied** until the view and authorization gates are legitimately completed and verified. No view, registry, key, approval, nonce ledger, checkpoint, or model was created or modified; no model training or evaluation occurred.

## 16. Consolidated owner action checklist

This is the single operational checklist for the remaining Phase 1 gates. Commands below are templates for authorized operators after the listed prerequisites exist; none was executed here. No production key, registry, view, approval, or nonce ledger was created. The corrected implementation hash is `2c992f5000e7d2346548f1a87f0375254570fc49e4f81122000abf398fc527b3`; frozen config hash is `322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5`.

### Current compatibility and authority summary

The current `DEFAULT_CONFIG` in `research/phrase/train.ts` was compared by the repository's canonical `hash()` against all four saved configuration records: `dataset/reports/phrase-v3-config.local.json`, `dataset/exports/phrase-v3/prepared-v1/training-config.json`, `dataset/exports/phrase-v3/run-v1/run.json` (`config` field), and `dataset/exports/phrase-v3/run-v1/lstm/training-config.json`. All four matched the current frozen hash `322b4e2c…` and all contain exactly `architectures: ["baseline", "gru", "lstm"]`. The current `buildModel()` has three compatible seven-class candidates over `[32,128]`; the GRU and LSTM definitions remain their existing recurrent branches. No config was changed. This confirms compatibility with recovered in-repository config, not historical Colab equivalence. The separate static 36-class alphabet model and its data/artifacts are outside this pipeline and must remain untouched.

| Gate/action | What Codex/local operator can do | Required owner or external authority | Status |
|---|---|---|---|
| Frozen candidate/config compatibility | Read and compare hashes/config records; this check is complete. | No further scope decision; owner already selected all three candidates. | **Verified; GO for compatibility only.** |
| Create train/validation view | Codex can run the existing `view` command only after the owner explicitly authorizes this protected derived-data operation; otherwise it can provide the documented command only. | Owner authorizes generation and a new absent output path; dataset operator runs it. | **Not authorized/performed.** Generation reads Prepared-v2 including test bytes, but writes only train/validation rows. |
| Review generated view | After authorized generation, Codex/local reviewer can run the read-only reader and report hashes/counts/contract without printing samples. | Owner or independent reviewer accepts the precise output before any signing. | **Pending view.** |
| Establish trusted registry | Local operator can validate a supplied external canonical registry against an independently communicated SHA-256 pin. Codex cannot establish the root of trust or claim an unprovided host is configured. | Owner/security authority names the trust custodian; external key custodian provisions public entries; a second reviewer independently verifies the key fingerprint, domain role, canonical bytes, and pin. | **Unverified; no registry/pin supplied.** |
| Designate signer | Codex can verify the software's schema and domain checks. | Owner names an eligible human Phase 6 approver/key custodian; the signer controls the matching offline Phase 6-only private key, and a second person reviews the approval. | **No signer designated.** |
| Sign Phase 6 approval | Codex can check a completed payload/envelope through non-training verification if separately requested; it must not invent identity, nonce, scope, or signature. | Owner authorizes the exact post-review scope; designated human signs offline with the registry-bound key. | **No approval; not authorized/performed.** |
| Start model training | Codex can run it only after every gate passes and a separate explicit training instruction. | Owner must separately authorize the actual run; Phase 6 approval must bind its exact run ID. | **Not authorized.** |

The detailed procedures immediately below specify the exact view-generation and review inputs, registry ceremony, signer custody, and Phase 6 payload. The approval schema requires the exact fields shown there, canonical UTC issue/expiry timestamps, a fresh canonical base64url nonce encoding 32 random bytes, no unknown fields, and a lifetime of at most seven days. The signer and verifier use the `BDSL-PHRASE-AUTH\0v1\0` domain-separated signature over canonical payload JSON. Phase 6 key permission is exclusive to `BDSL-PHRASE-PHASE6-TRAINING`; it cannot authorize Phase 7.

### 1. Trusted registry provisioning

**Current finding:** the verifier variables `PHRASE_APPROVAL_KEYRING` and `PHRASE_APPROVAL_KEYRING_SHA256` are unset in the inspected local process and absent from repository `.env*` files. The verifier must load a registry from a regular, non-symlink file outside the application workspace, not group/other writable, with canonical JSON bytes and an independently pinned SHA-256 (`authorization.ts:65–76,87–89`). This says nothing about a separate host; its configuration remains unknown. The repository has no production registry/key bootstrap command. Do not invent credentials or treat a key generated ad hoc as an authorized signing identity.

**Required external trust ceremony:** the owner/security authority identifies the Phase 6 key custodian and authorizes the trust root. The custodian uses the organization’s approved offline/HSM key-generation process; the Ed25519 private key remains encrypted, mode `0600` or stricter, offline, backed up under that process, and never enters this repository, the application host, or Colab. A second reviewer independently checks the public SPKI, fingerprint-derived ID, Phase 6-only role, validity interval, canonical registry bytes, and SHA-256 pin. Phase 7 uses a different key and is not needed for Phase 6 training.

Registry schema must be exactly `bdsl-phrase-trusted-keys/v1` with top-level fields `schema`, `keys`, `revoked`. A Phase 6 `keys` entry has exactly `keyId`, `publicKeySpkiBase64`, `domains`, `notBefore`, `notAfter`; `domains` must contain only `BDSL-PHRASE-PHASE6-TRAINING`. `keyId` is `ed25519-sha256-` plus the lowercase SHA-256 of canonical DER SPKI. Preserve any existing revocation entries; do not add a Phase 7 role to this key.

After the authorized custodian has supplied a public PEM outside the application checkout, these read-only commands derive the public fingerprint and canonical SPKI base64 (they do not create a key):

```sh
openssl pkey -pubin -in /secure/external/phase6-public.pem -outform DER | sha256sum
openssl pkey -pubin -in /secure/external/phase6-public.pem -outform DER | openssl base64 -A
```

The reviewer checks that the first digest exactly forms the suffix of `keyId` and the second output is the registry’s `publicKeySpkiBase64`. After the authorized registry custodian creates the canonical registry outside this repository, independently pin its bytes through a separate trusted channel. On the application host, an authorized operator can check the path, external-location rule, canonical serialization, schema, key fingerprint, permissions, and supplied pin without printing the registry:

```sh
node --experimental-strip-types --input-type=module -e '
import { loadPinnedRegistry } from "./research/phrase/authorization.ts";
await loadPinnedRegistry(process.argv[1], process.argv[2]);
console.log("trusted registry valid and pin matched");
' /absolute/external/phrase-v3-trusted-keys.json <independently-verified-sha256>
```

Only after independent verification should the controlled application process be configured in the same shell/session that launches its verifier. Replace placeholders with the supplied external path and out-of-band verified pin; do not commit these settings:

```sh
export PHRASE_APPROVAL_KEYRING="/absolute/external/phrase-v3-trusted-keys.json"
export PHRASE_APPROVAL_KEYRING_SHA256="<independently-verified-sha256>"
```

The external key custodian/reviewer must establish the trust root; the owner or authorized local operator may configure the local process after receiving the verified pin.

### 2. Authorized signer and custody

No authorized human signer or production key is identified in the project. **Owner action:** name the person/role permitted to approve Phase 6 and the custodian of the corresponding Phase 6-only key; arrange a second-person review. The signer code does not authenticate human identity. The named signer—not Codex or an unassigned operator—must control the offline encrypted PKCS#8 Ed25519 private key whose public key matches the externally pinned registry entry. On the signer workstation, after that authorization, set the four protected environment variables to approved paths/pin, for example:

```sh
export BDSL_SIGNER_APPLICATION_ROOT="/absolute/path/to/online-meeting-platform"
export BDSL_SIGNER_ENCRYPTED_PRIVATE_KEY="/secure/offline/phase6-ed25519-encrypted.pk8"
export BDSL_SIGNER_PUBLIC_REGISTRY="/secure/offline/phrase-v3-trusted-keys.json"
export BDSL_SIGNER_PUBLIC_REGISTRY_SHA256="<independently-verified-sha256>"
```

Enter the passphrase only at its hidden interactive prompt. Never send the private key/passphrase to the app host, repository, chat, or Colab.

The signer CLI only accepts an absolute payload path and absolute output path, both outside the application root, and creates the signed output exclusively. It validates payload schema, key-role/domain, fingerprint, validity/revocation, key match, registry canonical bytes and registry pin. No signer command should be run until the owner has named the signer and the external trust ceremony is complete.

### 3. Train/validation-only view creation

The required existing inputs are present at their approved identities: Prepared-v2 freeze (`9440cbfa…`), Prepared-v2 bytes (approved earlier as `6f390bbc…`; this continuation checked presence but did not reread its contents), prepared manifest (`3513f797…`), Phase 3 resolution manifest at `dataset/reports/phrase-v3-resolution-phase3-20261212T093358Z-02031ea2.json` (`58064a4a…`), and split manifest at `dataset/splits/phrase-v3-split-phase3-20261212T093358Z-02031ea2.json` (`0438fc8b…`). The approved split is train P001/P002/P005, validation P004, held-out test P003. Vocabulary/config/preprocessing and feature-order identities in the freeze match the generator contract. Existing approval directory and view are absent.

**Owner authorization and local operator:** choose a new, currently absent versioned output directory. Then, only after explicit authorization to create this private derived artifact, run:

```sh
npm run phrase:train -- view dataset/exports/phrase-v3/train-validation-view-v2
```

`createTrainValidationView()` reads the whole original Prepared-v2 file and validates it, including test bytes, then selects only train and validation into the view. Its manifest must say `testPartitionIncluded:false` and `testBytesAccessedDuringGeneration:true`. This is not zero-test-byte-access. The directory must be new; if the proposed path exists, choose another new version, never overwrite.

### 4. View review

Before any approval is signed, the owner/reviewer confirms the generator output contains only `view.json` and `manifest.json`, validates the view through the existing reader, and records the two file hashes. This read-only command prints only summary metadata/counts, not sample data:

```sh
node --experimental-strip-types --input-type=module -e '
import { readTrainValidationView } from "./research/phrase/view.ts";
const r = await readTrainValidationView(process.argv[1]);
console.log(JSON.stringify({
  manifestSha256: r.manifestSha256,
  viewSha256: r.viewByteSha256,
  trainCount: r.view.groups.train.length,
  validationCount: r.view.groups.validation.length,
  testPartitionIncluded: r.manifest.testPartitionIncluded,
  testBytesAccessedDuringGeneration: r.manifest.testBytesAccessedDuringGeneration,
  inputShape: r.view.inputShape,
  featureOrder: r.manifest.preprocessing.featureOrder,
  trainingConfigSha256: r.view.trainingConfigSha256
}, null, 2));
' dataset/exports/phrase-v3/train-validation-view-v2
```

The reviewer checks these identities against the frozen source values and approval scope: freeze path/hash; prepared byte/canonical identities; source-manifest hash; exact resolution/split paths and hashes; seven-class vocabulary hash; `[32,128]` input and Right-first order `right.xyz[63], left.xyz[63], right.present, left.present`; config hash `322b4e2c…`; train/validation partition hashes/counts and signer separation; test absent from the view. The generated sidecar records that test bytes were accessed during generation. The view reader validates hashes and schema, but it does not turn view generation into test-blind preparation.

### 5. Phase 6 approval payload and signing

The payload must contain **exactly** these keys and no extras; hashes and paths marked “from reviewed view” are filled only after view review:

```json
{
  "schema": "bdsl-phrase-approval/v1",
  "domain": "BDSL-PHRASE-PHASE6-TRAINING",
  "approvalId": "<unique-owner-approved-id>",
  "keyId": "ed25519-sha256-<full-public-SPKI-sha256>",
  "issuedAt": "<canonical-UTC-timestamp>",
  "expiresAt": "<canonical-UTC-timestamp-no-more-than-7-days-later>",
  "nonce": "<fresh-canonical-base64url-encoding-of-32-random-bytes>",
  "operation": "train",
  "freeze": {
    "path": "dataset/exports/phrase-v3/prepared-v2/freeze.json",
    "sha256": "9440cbfa43614df162aed35b973aa92f3a155ce6a0ce108780e9d46c8271bf43"
  },
  "trainValidationView": {
    "path": "<reviewed-relative-view-directory>",
    "manifestSha256": "<reviewed-manifest-byte-sha256>",
    "contentSha256": "<reviewed-view-byte-sha256>"
  },
  "trainingConfigSha256": "322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5",
  "trainingImplementationSha256": "2c992f5000e7d2346548f1a87f0375254570fc49e4f81122000abf398fc527b3",
  "outputRunId": "<new-exclusive-owner-approved-run-id>"
}
```

The owner approves the exact scope (baseline + GRU + LSTM), view, output run ID, expiry and signer. The designated Phase 6 signer stores the canonical payload file outside the application checkout and signs it on the offline workstation. With the four signer environment variables set to the approved external paths/pin, the exact CLI form is:

```sh
node --experimental-strip-types src/cli.mts /secure/external/phase6-payload.json /secure/external/phase6-approval-envelope.json
```

Run from the offline signer checkout in an interactive terminal; it prompts for the key passphrase without echo and refuses existing output. A second reviewer verifies the payload and signature against the pinned Phase 6-only registry. Transfer the resulting envelope into a private `dataset/exports/phrase-v3/approvals/` directory/file using a controlled channel and exclusive creation (`0700` directory, `0600` regular non-symlink file); compare its SHA-256 with the signed output. The local verifier later checks the signature, scope, expiry, key role/revocation and registry pin and consumes the nonce at training invocation. Do not invoke `train` as a verification shortcut: it consumes the approval and starts training. The legacy unsigned memo is invalid.

### 6. Who can do what; closure state

| Action | Can be done by owner/local operator? | External authorized party required? |
|---|---|---|
| Choose already frozen all-three-candidate scope and recovered config | **Done by owner** | No |
| Verify/pin an existing external registry | Local operator can validate supplied registry/pin | **Yes** for custodian/public-key authority and independent pin review; separate host status is currently unknown |
| Create train/validation view | Local dataset operator, only after explicit owner authorization | No external key party, but owner authorization and privacy review are required |
| Review view hashes/counts/contract | Owner/reviewer locally | Independent review is recommended before signing |
| Sign Phase 6 approval | Not by an unspecified local process | **Yes:** named owner-designated Phase 6 signer with custody of matching offline key; second-person approval review |
| Train/evaluate | Not in this checklist | Training requires the completed Phase 6 gate and a later explicit training instruction; evaluation requires independent Phase 7 approval |

**Phase 1 operational closure remains NOT SATISFIED.** The implementation identity is corrected; owner scope/config decisions and historical-Colab waiver are resolved. The local trusted registry is not configured, external registry status and named signer are unknown, and the view and signed approval do not exist. GRU and LSTM are both **NO-GO for training** until those gates are completed. No key, registry, view, approval, nonce ledger, model, training, or evaluation was created/performed for this checklist.

### Owner decision reaffirmed

The owner reaffirmed the existing experiment decision: keep all three frozen phrase candidates (baseline, GRU, and LSTM), preserve the independent 36-class alphabet recognition system untouched, and use the recovered in-repository frozen configuration without requiring historical Google Colab equivalence. Preserve the existing architectures, `[32,128]` preprocessing/features, and seven-class mapping. No config or artifact change is requested by this decision.

**Formal authorization still required before Phase 6:** (1) owner authorization to create and review the train/validation view; (2) owner/security authority designation of the human Phase 6 signer/key custodian and approval of the external registry trust root; (3) independent review and configuration of the public registry and its external SHA-256 pin; (4) after the view is reviewed, explicit authorization for the designated signer to issue the Phase 6 approval bound to the exact view, freeze, frozen config hash, corrected implementation hash, nonce, expiry, and new run ID. A separate later instruction is required to start training; Phase 7 evaluation requires separate approval. This reaffirmation does not itself authorize view generation, key provisioning, signing, training, or evaluation.

## 17. Owner-authorized Phase 1 operational closure

This section records the latest execution and supersedes earlier “view/approval absent” status statements above. It closes local Phase 1 readiness only; it does not start training, evaluation, or Phase 2.

### Code-enforced gates vs. process-only gates

- `research/phrase/view.ts:createTrainValidationView()` enforces the approved Prepared-v2/freeze/config/source identities, validates the whole source object, and emits a view with only `train` and `validation`; the generated manifest explicitly records `testPartitionIncluded:false` and `testBytesAccessedDuringGeneration:true`.
- `readTrainValidationView()` validates the exact view/manifest schemas, byte and canonical hashes, split ownership, no duplicate IDs/features, seven-class training coverage, `[32,128]` shape, and Right-first feature order. The actual read-back found no test group.
- `trainAuthorizedView()` enforces the real-recordings purpose, frozen config hash and current training implementation hash; it verifies the signed Phase 6 approval and exact scope before consuming the nonce and fitting. This entry point was not called.
- `verifyApprovalFile()` and the offline signer enforce strict Phase 6 payload shape, canonical signature bytes, Ed25519 key fingerprint, key validity/revocation, domain role, external registry SHA-256 pin, and approval file permissions. Signature and scope verification passed for the new approval.
- `codeIdentity()` hashes the declared implementation files; `TRAINING_IMPLEMENTATION_FILES` includes `approval-schema.ts`. Current identity is `2c992f5000e7d2346548f1a87f0375254570fc49e4f81122000abf398fc527b3`, matching the signed approval. Config identity is `322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5`.
- The verifier requires an external registry path and matching SHA-256 supplied via `PHRASE_APPROVAL_KEYRING` and `PHRASE_APPROVAL_KEYRING_SHA256`; it does not itself establish who controls the pin. An independently reviewed out-of-band pin and second-person review are documented process controls, not cryptographic proof of human identity. Under the owner's explicit single-owner decision, this execution used an owner-designated local Phase 6 key and self-pinned registry.
- “Yeasin is the authorized human owner/signer” is an owner governance assertion; the executable code authenticates the registered key and approval scope, not a person's civil identity. The 36-class alphabet recognizer, existing phrase checkpoints, Prepared-v1/Prepared-v2, approved manifests, source bundles, and training code were not modified by this closure operation.

### Artifacts created and verified

| Artifact | Path | SHA-256 / result |
|---|---|---|
| Train/validation view JSON | `dataset/exports/phrase-v3/train-validation-view-v2/view.json` | `1abbf367df2a341a59787a190499137efba91068e5071160b14df202d25f1edc` |
| View sidecar manifest | `dataset/exports/phrase-v3/train-validation-view-v2/manifest.json` | `54f7e98f916751de3efc0a33ef6af3e97645c3bca8ab9fa4e31c318c76e33928` |
| Local Phase 6 public registry | `/tmp/bdsl-phrase-v3-phase6-owner-20261212T153319Z/trusted-keys.json` | `76aa9eafbcfb4f677ab2a404b0de09891d0b0f40db1e7ecab4f7b4bf0829d043` |
| Phase 6 key ID (public fingerprint) | Registry entry | `ed25519-sha256-761198fd3d47311dd0715c935f6dc1f0c2b86f88a2d42ad1c65fd4aa22db69b0` |
| Signed Phase 6 approval | `dataset/exports/phrase-v3/approvals/phase6-owner-20261212T153319Z.json` | `e03ed7b34ab08b941b3f974b26cbcc85891acd5db8ed4705ed460e40ad138b0c` |
| Verification audit event | `dataset/exports/phrase-v3/security/authorization-audit.jsonl` | `a64b5efc2afec0e80435066f3c06b85cdf542325618a638bde75e725d10706e6` |

The encrypted private key and passphrase file are outside the repository in the same private `/tmp/bdsl-phrase-v3-phase6-owner-20261212T153319Z/` directory, with directory mode `0700` and file mode `0600`; their secret contents are intentionally omitted. `/tmp` is ephemeral local custody, not a durable offline backup. The local public registry pin is `76aa9eafbcfb4f677ab2a404b0de09891d0b0f40db1e7ecab4f7b4bf0829d043`; to use this verifier configuration in a later local operation, the operator must supply that registry path and pin as the two `PHRASE_APPROVAL_KEYRING*` environment variables. No production or Colab key provisioning is claimed.

### Verification evidence and final status

- `npm run phrase:train -- view dataset/exports/phrase-v3/train-validation-view-v2` succeeded and returned the view and manifest hashes above.
- Read-back through `readTrainValidationView()` passed. It found exactly two view files (`view.json`, `manifest.json`), 218 train rows and 62 validation rows; class counts match the approved split; `testGroupPresent:false`; `testPartitionIncluded:false`; `testBytesAccessedDuringGeneration:true`; shape `[32,128]`; Right-first feature order; and the approved freeze/config identities.
- `npm run phrase:train -- training-identity` returned config hash `322b4e2c…` and implementation hash `2c992f50…`, with all three candidates. All four saved config records were separately compared to the current `DEFAULT_CONFIG` and matched.
- The repository's `verifyApprovalFile()` plus `assertPhase6ApprovalScope()` both passed for approval `phase6-yeasin-20261212t153319z-0210a5ac`, domain `BDSL-PHRASE-PHASE6-TRAINING`, run ID `phrase-v3-phase6-owner-20261212t153319z`, exact freeze/view/config/implementation hashes, and expiry `2026-12-18T15:33:19Z`. The nonce remains unconsumed. The reserved run directory does not exist.
- Protected byte hashes still match: freeze `9440cbfa43614df162aed35b973aa92f3a155ce6a0ce108780e9d46c8271bf43`; Prepared-v2 `prepared.json` `6f390bbc0cce358098ca18d0094f518d9a3430e607637735fb3025290a43786d`; Prepared-v2 manifest `3513f79700901061a75b8bb5657734cd905aae76c06c7a5df1620440ee365e76`; Phase 3 resolution `58064a4faf597b00f5d49b1c5d01d67b90fddd9e6b81c61efc18891ecb540cfe`; Phase 3 split `0438fc8b4d08cc07f3393d7302adfbfb62051c97f7c3332bdca91cd6d2fa2da6`.
- `git diff --check` passed before this report update; the repository already contained unrelated user working-tree modifications, which were preserved. This closure created the versioned train/validation view, approval envelope, and verifier audit log, and updated this already-existing audit report; no existing data/checkpoint/model/code file was edited.
- No training, test evaluation, model export, or Phase 2 work was performed. Phase 7 remains separately approval-controlled.

**Phase 1 verdict: CLOSED (Ready for Phase 2).** This verdict means the owner-authorized local view and signed Phase 6 gate were created and verified. It is not production key-readiness: `/tmp` key custody is ephemeral and not independently reviewed. The approval is valid only until `2026-12-18T15:33:19Z`, is bound to one new run ID, and must not be used after expiry or for any other run. Any later training requires the owner’s separate instruction; any later evaluation requires a separate Phase 7 approval.
