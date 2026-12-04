# QUE repository branch cleanup

GitHub verification recorded 46 remote branches and 12 open pull requests before cleanup. It recorded **2 branches and 1 open PR** after cleanup. `main` remains at `933a9cee09a342232c94de1c1b43c5614c08fc63`. `integration/que-core-consolidation` is the only active development branch, with [draft PR #36](https://github.com/devrahmanbd/quesystem/pull/36) open against `main`. Its previous acceptance and security gates still block merge.

GitHub reported neither retained branch as protected. The cleanup created [an active tag ruleset](https://github.com/devrahmanbd/quesystem/rules/28739245) that blocks updates and deletion only for the new archive prefix and has no bypass actors. Before deletion each original remote branch tip was verified as reachable from an annotated tag whose object and peeled commit both matched GitHub. The deletion used a single normal atomic Git push with a pre-push tip check, without rewriting any branch. No live deployment or database change was part of cleanup.

## PR dispositions

- [#23](https://github.com/devrahmanbd/quesystem/pull/23) closed with a preservation link. The governing November migration already normalizes blank phones on idempotent replay and includes the D-1 SQL proof. The exact proposal is archived.
- [#25](https://github.com/devrahmanbd/quesystem/pull/25) closed with a preservation link. The release-gate evaluator, its unit tests and the TypeScript gate already exist. The unique DR, release CI and evidence work remains deferred at its exact tagged tip.
- [#26](https://github.com/devrahmanbd/quesystem/pull/26) closed with a preservation link. The same six-field waitlist projection and the projection regression coverage are present. The later migration also restricts sensitive direct Data API columns.
- [#27](https://github.com/devrahmanbd/quesystem/pull/27) closed with a preservation link. The guard implementation, types declaration and tests match. Current configuration also contains the later staff/customer scope.
- [#28](https://github.com/devrahmanbd/quesystem/pull/28) closed with a preservation link. All seven proposed migration bodies are present, including the protected offered-slots RPC and PT409 contract. The current wrappers and SQL regression files supersede the port.
- [#30](https://github.com/devrahmanbd/quesystem/pull/30) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#31](https://github.com/devrahmanbd/quesystem/pull/31) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#32](https://github.com/devrahmanbd/quesystem/pull/32) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#33](https://github.com/devrahmanbd/quesystem/pull/33) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#34](https://github.com/devrahmanbd/quesystem/pull/34) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#35](https://github.com/devrahmanbd/quesystem/pull/35) closed with a preservation link. The exact source commit is reachable from PR #36 and its protected checkpoint.
- [#36](https://github.com/devrahmanbd/quesystem/pull/36) remains open and draft.

## Core fixes carried forward

Imported only the Locations route and its focused browser regression from the archived frontend branch. The editor validates time zones, disables save during delete confirmation, refreshes the directory before stale edits and removals, and offers permission retry. The stale-editor check is client-side and does not supply a database compare-and-swap guarantee. The alternate booking client from that branch remains archived because the consolidation already uses an authoritative booking snapshot.

Locations commit `3a86ebae91f0208742fea92362c47e7f2d7eeea5`. `bun run test --maxWorkers=2` passed with 3,984 tests passed and 9 skipped. `bash scripts/check-tsc-baseline.sh` reported 176 known sites and zero additions. `QUE_BUILD_TARGET=staging bun run build:production` passed the production client and Nitro SSR checks with loopback configuration. `bunx playwright test tests/e2e/locations-containment.spec.ts --project=chromium --workers=1 --retries=0 --reporter=list` passed against a same-origin loopback QUE, GoTrue 2.199.0 and PostgREST 16.6. The temporary local config disabled video because the pinned FFmpeg was unavailable. The disposable legacy owner had the owner membership normally written by onboarding. Chromium exercised validation, status persistence, removal in another tab, stale-edit rejection, and five viewport widths. PostgreSQL confirmed zero remaining probe rows.

[Desktop screenshot](locations-cleanup/desktop.png) · [Mobile screenshot](locations-cleanup/mobile.png)

## Annotated archive tags

| Source checkpoint | Exact commit | Protected tag |
| --- | --- | --- |
| `main` | `933a9cee09a342232c94de1c1b43c5614c08fc63` | [que-archive-2026-12-04--main-checkpoint](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `integration/que-core-consolidation` | `af38bfe813041b42d7032abb96f837a1e2f50f7b` | [que-archive-2026-12-04--consolidation-checkpoint](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `archive/design/workspace-skin-505975e8` | `505975e8d9c340bbd577e4600349934d95043f56` | [que-archive-2026-12-04--archive--design--workspace-skin-505975e8](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--design--workspace-skin-505975e8) |
| `archive/phase/c-followup-6f6-content` | `65e96891c39f17e470d636e05db6dd57507897a4` | [que-archive-2026-12-04--archive--phase--c-followup-6f6-content](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-content) |
| `archive/phase/c-followup-6f6-rows` | `09b328657a40b7074543340121c554aebdb6cd3e` | [que-archive-2026-12-04--archive--phase--c-followup-6f6-rows](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-rows) |
| `archive/phase/c-followup-6f6-shell` | `b531d4a9df2c1c6fab630c509c64dc72e01ba6f3` | [que-archive-2026-12-04--archive--phase--c-followup-6f6-shell](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-shell) |
| `archive/redesign/marketing-v2` | `1e6ae3aa568ecb0e357242fd1ba0d4b39a34546f` | [que-archive-2026-12-04--archive--redesign--marketing-v2](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--redesign--marketing-v2) |
| `codex/phase01-frontend-core-gaps` | `50485c34b5d7d99c13bae6884c4a279ac6366613` | [que-archive-2026-12-04--codex--phase01-frontend-core-gaps](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--codex--phase01-frontend-core-gaps) |
| `integration/que-dashboard-main` | `578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca` | [que-archive-2026-12-04--integration--que-dashboard-main](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-dashboard-main) |
| `integration/que-dashboard-main-48ddb143` | `a9bab8259a160ed1263252c96ec3e5733ebde4b9` | [que-archive-2026-12-04--integration--que-dashboard-main-48ddb143](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-dashboard-main-48ddb143) |
| `integration/que-home-reporting` | `2e7899aaf907d0a40bbcd3e70459d13052d3b86e` | [que-archive-2026-12-04--integration--que-home-reporting](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-home-reporting) |
| `jules-2133464326171482481-f9a80d39` | `d49e6ed3178ea50793e97c214798503c47945596` | [que-archive-2026-12-04--jules-2133464326171482481-f9a80d39](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--jules-2133464326171482481-f9a80d39) |
| `muse/d1-fingerprint-fix` | `d35809d4ca6d445c4adeb12b7f251897432c75dc` | [que-archive-2026-12-04--muse--d1-fingerprint-fix](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--d1-fingerprint-fix) |
| `muse/integration-backend-contracts` | `7bae1d91bf8d339061d09c2288c2e15ebcda2161` | [que-archive-2026-12-04--muse--integration-backend-contracts](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--integration-backend-contracts) |
| `muse/scope-guard-for-codex` | `fd3499d4550a6fc24aaab3ff082cb194078b893d` | [que-archive-2026-12-04--muse--scope-guard-for-codex](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--scope-guard-for-codex) |
| `muse/waitlist-projection-for-codex` | `cc8fbc95a46a9e45e60a1eb312f9874fd7f6e2a8` | [que-archive-2026-12-04--muse--waitlist-projection-for-codex](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--waitlist-projection-for-codex) |
| `phase/17-3-reproducible-release-evidence` | `3558b54bd8aef5278d455b9a3f384aab441be51b` | [que-archive-2026-12-04--phase--17-3-reproducible-release-evidence](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--phase--17-3-reproducible-release-evidence) |

## Deleted branch refs

| Deleted branch | Original tip | Preservation |
| --- | --- | --- |
| `archive/design/workspace-skin-505975e8` | `505975e8d9c340bbd577e4600349934d95043f56` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--design--workspace-skin-505975e8) |
| `archive/phase/c-followup-6f6-content` | `65e96891c39f17e470d636e05db6dd57507897a4` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-content) |
| `archive/phase/c-followup-6f6-rows` | `09b328657a40b7074543340121c554aebdb6cd3e` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-rows) |
| `archive/phase/c-followup-6f6-shell` | `b531d4a9df2c1c6fab630c509c64dc72e01ba6f3` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--phase--c-followup-6f6-shell) |
| `archive/redesign/marketing-v2` | `1e6ae3aa568ecb0e357242fd1ba0d4b39a34546f` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--redesign--marketing-v2) |
| `chore/refresh-bun-lock` | `d5e3cc71404179f01453777c2743dd12b86d75eb` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `codex/account-security-integrity` | `84b2cad938680113654bb7d9ef3189e87980fa73` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `codex/phase01-customer-account-actions` | `e4c8e57b20fe88f07ad96ad070c9d9ff9773a2cf` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `codex/phase01-dashboard-29` | `a61f6deba71d7941c7fe3cede1256ec677cfadc4` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `codex/phase01-frontend-core-gaps` | `50485c34b5d7d99c13bae6884c4a279ac6366613` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--codex--phase01-frontend-core-gaps) |
| `codex/phase01-qa-fixture-runner` | `b2b3c05d7da8c9d2e79fac5b851840ea6cd070a6` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `codex/phase01-staff-customer-29` | `0a4f8a6b74625a7dd05b063b601092fd4dad3aa6` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `design/workspace-skin` | `505975e8d9c340bbd577e4600349934d95043f56` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--archive--design--workspace-skin-505975e8) |
| `docs/reconcile-visual-source-of-truth` | `9d609cd017cb72aa7f9d499bd8ed6124ab3b527d` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `integration/que-dashboard-main` | `578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-dashboard-main) |
| `integration/que-dashboard-main-48ddb143` | `a9bab8259a160ed1263252c96ec3e5733ebde4b9` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-dashboard-main-48ddb143) |
| `integration/que-home-reporting` | `2e7899aaf907d0a40bbcd3e70459d13052d3b86e` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--integration--que-home-reporting) |
| `jules-2133464326171482481-f9a80d39` | `d49e6ed3178ea50793e97c214798503c47945596` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--jules-2133464326171482481-f9a80d39) |
| `muse-on-backend` | `d734ad591464a0bd5cf0b94106a054c99b497cfe` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/assurance-db` | `b76874fe291c56394841bdbb123cca77cd9e4ad3` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/auth-session-enforcement` | `a33ff5280c4936d99079405351acdeb5c4da8fcc` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `muse/backend-security-hardening` | `1164b96ec685b2f9873f8db3deff50cbc6b309fa` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `muse/d1-fingerprint-fix` | `d35809d4ca6d445c4adeb12b7f251897432c75dc` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--d1-fingerprint-fix) |
| `muse/docs-honesty` | `f24b07540fae59cdfad1edb90a5f857e84ba9747` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/integration-backend-contracts` | `7bae1d91bf8d339061d09c2288c2e15ebcda2161` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--integration-backend-contracts) |
| `muse/payments` | `49c2795d733675c7ba1812f5b8995ccea30e6e21` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/phase01-core-completion` | `bdff7a36a34e0af4b9e6d94beca0388524edaa26` | [PR #36 checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--consolidation-checkpoint) |
| `muse/scope-guard-for-codex` | `fd3499d4550a6fc24aaab3ff082cb194078b893d` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--scope-guard-for-codex) |
| `muse/waitlist-projection-for-codex` | `cc8fbc95a46a9e45e60a1eb312f9874fd7f6e2a8` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--muse--waitlist-projection-for-codex) |
| `muse/ws15-conflict-code` | `d734ad591464a0bd5cf0b94106a054c99b497cfe` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws19-integrations-fail-closed` | `2d9418f42e42937948218186f23334924eb4c43d` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws22-od1-honesty-core` | `995cb3972c115c8aca92b4f770a0b424baa7883d` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws26-f1-locations-spec` | `189e474cb9181a74402a902d437b8785217946ef` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws27-gitleaks-allowlist` | `d8ae0ec61aab53a8b5d1425dec069c09212def8d` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws31-compliance-evidence` | `c7a37013a81afcdf60af646ee1317026eb64e332` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws31-dr-evidence` | `9d1cf8cc0d2dc87b5f22374459b6decc24a82948` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws33-listmybookings-projection` | `1bf7bdff862a9ec94cc5f51b295efba27fa38793` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38-integration` | `8d37446773b45f53974c2707d186ec202fff4bee` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38a-claims` | `ec1ad79c9ad1e07bdd1f618ed635ac66b2a3d423` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38b-seo-routes` | `bfe216bb17a44fd8aba47cc4a555fc960472b398` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38c-book-hydration` | `1640687b40ecaae67bf97614e47b5b53e62ed71f` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38d-customer-block` | `7011cc1c27f357925eac88393523837c692b61d0` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `muse/ws38e-visual` | `9fe11a406e4d4b558f7052c334887e1b2b908296` | [Main checkpoint ancestry](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--main-checkpoint) |
| `phase/17-3-reproducible-release-evidence` | `3558b54bd8aef5278d455b9a3f384aab441be51b` | [Exact archive tip](https://github.com/devrahmanbd/quesystem/tree/que-archive-2026-12-04--phase--17-3-reproducible-release-evidence) |

## Remaining branch removal

Delete `integration/que-core-consolidation` only after PR #36 merges and its final commits are verified reachable from `main`. No scheduled cleanup or automatic merge has been configured.
