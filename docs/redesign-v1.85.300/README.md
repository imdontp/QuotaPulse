# Overview activity request scheduling

The Activity rail now starts its usage-event reads once the runtime graph is available while usage and comparison requests run in parallel. Overview still commits the existing coherent snapshot after the required results arrive.

On the same in-memory fixture, holding the usage API response for 2400 ms caused Review295 to start its first activity request 441 and 1437 ms after the response gate opened. The candidate started it 2404 and 2443 ms before the gate opened. Each run made 22 non-stream API requests. Wall-clock data-element times varied substantially (baseline 7329/7135 ms, candidate 22284/6489 ms). This test establishes request overlap. A separate controlled benchmark is needed to establish end-to-end speedup.

The production web build and 40 targeted activity and runtime tests passed. The 1586 × 992 English dark fixture capture reproduced byte-for-byte and matched the last Overview checkpoint.

To reproduce, copy the harness into tmp, set QP_FIDELITY_ONLY=overview and assign different QP_FIDELITY_PHASE values for each version. Point QP_FIDELITY_WEB_ROOT at the extracted Review295 web dist for the baseline and unset it for the local production build. Run node --import tsx tmp/overview-usage-overlap300.mts.
