# History record table styling

The desktop dark table now uses project identity badges with the existing stable project palette. The header and timestamp use the reference blue-gray contrast. The project name and record kind still come from the same recorded data.

At 1672 × 941 the English dark fixture reduced mean absolute RGB difference from 23.31203 to 22.70015 in the table crop (240, 522) to (1370, 896), and from 16.12490 to 15.96054 across the viewport. The changed pixels were inside the table. Both built captures matched.

The production build and all 19 History selection, focus and motion tests passed. In Chromium, project labels matched their titles, Enter selected the requested record and closing its rail restored focus to its row action.

[Current image](history.png), [capture receipt](verification.json) and [keyboard check](table-interaction.json).
