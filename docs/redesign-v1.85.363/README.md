# Windows review process shutdown

The Windows stop helper waits for each verified wrapper PID and creation timestamp to leave the process list. A process can briefly appear without its command line after the stop signal. Matching the previously verified identity covers that interval. Child-process polling still checks the isolated profile path.

The regression reproduced the early return with a simulated Windows process record whose command line disappeared. The updated helper waited once and accepted the next snapshot, where the same PID belonged to a different process. A separate test with two owned, inert Node processes confirmed both original identities reached terminal state before the script returned. Run the deterministic regression with `./scripts/check-review-stop-identity.ps1`.

Review362 uses the earlier stop helper. Its archive rollback verifier waits for the recorded process identities before checking profile data.
