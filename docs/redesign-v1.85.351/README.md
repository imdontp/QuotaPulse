# Models comparison

Tokens, Calls and API value can be sorted from the table headers. The active header exposes the direction on screen and through `aria-sort`. The controls use the existing route state and ranking, including the rule that rows without a known API value sort last. The desktop header stays visible while the results scroll. Known provider and maker IDs render with their existing display names while the recorded provider ID remains on the cell and in the route.

## Dense comparison against the concept

The earlier all-dashboard capture used six model/provider identities. The dedicated comparison fixture uses twelve identities and 192 synthetic usage events with 721,000,000 total tokens across the same month. Token amounts were chosen consistently for the fixture because the concept's overall amount and table rows disagree. The production build rendered all twelve rows above the bottom of the table at 1672 × 941 in English dark mode, both before and after the change. The detailed API independently returned twelve groups and the same 721M total. [Models capture](models.png) · [Fixture, row geometry and verification](verification.json)

With the same dense fixture, the unmasked mean absolute RGB delta against the concept in the table decreased from 20.3151 to 20.2692 on a 0–255 scale. The full screen moved from 16.0606 to 16.0529. Both builds repeated byte for byte at the original viewport. The colored sparklines use the fixture's observed buckets, and priced-call coverage retains its production meaning. Visual acceptance remains open. Windows Review346 predates this change.

TypeScript, the production build, all 390 web tests and `npm run test:ui` passed. The four Models browser capture pairs passed in Thai and English, dark and light, with three byte-identical. The same run verified keyboard sorting and sticky headers in dense 20-row results. The twelve-model fixture verified all three columns in both directions and document width at 390, 900, 1280, 1440 and 1672 pixels.
