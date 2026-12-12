# Phase 3 — Prepared-v2 Split Verification

**Status:** Phase 3 data/split verification **CLOSED**. This review used the approved freeze, non-feature manifests and the train/validation-only view. It did not open `prepared-v2/prepared.json` or inspect held-out P003 features/predictions.

## Verified dataset and provenance

- Vocabulary IDs remain 0–6 in order: `hello`, `good_morning`, `good_night`, `how_are_you`, `i_am_fine`, `good_afternoon`, `unknown`.
- Input representation is `[32,128]`, `phrase-frame-index-v1`, with feature order Right coordinates, Left coordinates, Right presence, Left presence.
- Prepared-v2 byte SHA-256 recorded by the approved freeze/view manifest: `6f390bbc0cce358098ca18d0094f518d9a3430e607637735fb3025290a43786d`. Canonical prepared identity: `4ea210b599ef5598ce0bb0518c68a8f36eb88f1a8bef1b7a8b84a59983385373`. Freeze manifest SHA-256: `9440cbfa43614df162aed35b973aa92f3a155ce6a0ce108780e9d46c8271bf43`.
- Source-manifest SHA-256: `c89e772bace14257efbfec421ae62521b0e62abc76e0ffee2cb42d99e1602e31`.
- Resolution manifest `dataset/reports/phrase-v3-resolution-phase3-20261212T093358Z-02031ea2.json`: SHA-256 `58064a4faf597b00f5d49b1c5d01d67b90fddd9e6b81c61efc18891ecb540cfe`.
- Split manifest `dataset/splits/phrase-v3-split-phase3-20261212T093358Z-02031ea2.json`: SHA-256 `0438fc8b4d08cc07f3393d7302adfbfb62051c97f7c3332bdca91cd6d2fa2da6`.
- Train/validation view `dataset/exports/phrase-v3/train-validation-view-v2/view.json`: SHA-256 `1abbf367df2a341a59787a190499137efba91068e5071160b14df202d25f1edc`. Its sidecar manifest SHA-256 is `54f7e98f916751de3efc0a33ef6af3e97645c3bca8ab9fa4e31c318c76e33928`. The view contains only `train` and `validation` keys.

The prepared byte hash above is verified by comparing the freeze and view-manifest bindings; `prepared.json` itself was intentionally not read in this review to preserve the test-data boundary.

## Split and coverage

| Partition | Samples | Class counts 0–6 | Participant/session assignment |
|---|---:|---|---|
| Train | 218 | `[38,33,28,39,37,28,15]` | P001: S001/S002/S003; P002: S001; P005: S001 |
| Validation | 62 | `[10,7,10,10,10,5,10]` | P004: S001 |
| Held-out test | 48 | `[18,6,6,6,6,6,0]` | P003 exclusively, by participant-level split selector |

The approved split manifest assigns whole participants to disjoint partitions, so there is no signer/session leakage. The train/validation view's actual rows agree with their manifest counts, class distributions and participant/session assignments. The test partition was confirmed from the split and prepared manifests only; its feature rows were not opened. Known coverage limits: P005 has no class 2 (`good_night`) or class 5 (`good_afternoon`); P003 has no class 6 (`unknown`), so independent held-out Unknown performance is unavailable.

## Phase 4 input check (no upload or training performed)

| Input | Exact path | Size | Identity |
|---|---|---:|---|
| Train/validation-only view JSON | `dataset/exports/phrase-v3/train-validation-view-v2/view.json` | 30,178,908 bytes (30.179 MB; 28.78 MiB) | SHA-256 `1abbf367df2a341a59787a190499137efba91068e5071160b14df202d25f1edc` |
| Frozen training configuration JSON | `dataset/exports/phrase-v3/prepared-v1/training-config.json` | 261 bytes (0.000261 MB) | Canonical config SHA-256 `322b4e2ca9565286b816731fd71eaafd8f353e0dcc4fdd58de942e7366a2a8e5`; file-byte SHA-256 `2ff2701df786ee55b7b896dc66097cc27238a5cd69c50ba86de7a9ef0545c04d` |

The Prepared-v2 freeze stores this configuration inline; the path above is the existing standalone JSON whose canonical config hash matches the freeze. Its candidate list is **Baseline, GRU and LSTM**. Running only Baseline and GRU would differ from the frozen candidate scope and needs a separate owner decision/configuration approval before training. Also, `research/phrase/SECURITY.md` states that Colab is outside the verifier trust boundary: never upload test data, private keys, signing passphrases, registry-pin authority or the nonce ledger; Colab results are not protected by the local Phase 6 verifier. This report verifies safe input files only; it does not authorize or start Colab training.

## Verification performed

- `readTrainValidationView()` independently validated the view and sidecar against approved provenance and returned the expected view and manifest hashes.
- Read only `freeze.json`, Prepared-v2's metadata-only `manifest.json`, the Phase 3 split/resolution manifests, the train/validation view and the standalone configuration JSON. No prepared test feature or prediction was accessed.
- Confirmed train and validation counts, class distributions, participant/session assignments, pairwise signer separation, vocabulary order, input shape and the known missing-class limitations above.
- No dataset, manifest, checkpoint, model, training configuration or 36-class alphabet artifact was modified. No training or evaluation occurred.

**Phase 3 verdict: CLOSED — data and leakage-safe split verified.** Phase 4's input artifacts are identified. Actual Phase 4 training remains unstarted and requires its own authorization and resolution of the Baseline/GRU-only versus frozen three-candidate scope; the Colab trust-boundary limitation also remains applicable.
