# Models selection layout and cold-load profile

The Models selection effect read DOM geometry on mount and data refresh before deciding whether motion could run. Layout effects now read row geometry only for a fresh selection intent and detail geometry only for a fresh or pending selection. The decision state still processes every observation, including disqualification and cancellation.

| Three-run median | Review295 ZIP | Candidate build |
| --- | ---: | ---: |
| Trend chart visibly ready | 5370 ms | 2799 ms |
| CDP renderer task duration | 4161 ms | 2305 ms |
| CDP renderer layout duration | 1017 ms | 400 ms |

The same synthetic fixture, cold headless Chrome and reduced-motion settings were used in two sequential batches. Host load was uncontrolled. The baseline's shared geometry helper appeared among the hot sampled functions in each run and was absent from the candidate's top 20 in each run. The timings suggest improvement without isolating how much of the wall-clock difference came from the change. The two event-stream requests were sequential in the baseline traces, with the first aborted before the second began.

All 15 targeted motion tests passed. The first browser attempt found a still-running animation at the harness's final checkpoint. The unchanged browser assertions then passed against both Review295 and the candidate in sequential runs. This initial timing failure remains an observation. Both candidate reduced-motion captures matched each other and the Review295 Models image by SHA-256. The candidate is a local production web build.

For reproduction, copy profile-models295.mts to tmp, set QP_FIDELITY_ONLY=models and QP_FIDELITY_PHASE to separate run names, and run node --import tsx tmp/profile-models295.mts. For the baseline, set QP_FIDELITY_WEB_ROOT to packages/web/dist under the extracted Review295. For the candidate, clear that variable and build the web workspace first.
