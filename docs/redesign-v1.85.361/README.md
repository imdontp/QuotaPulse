# Cost chart interval

The interval selector sits beside the chart legend, as in the concept. Hourly, daily, weekly, and automatic aggregation use the existing API. The selection stays in the URL and retains focus during a new request. The selected date range, source and monetary basis carry through to the request. The chart still offers the scoped History link and a recorded-data table.

The production build and all 391 web tests passed. The browser verified 16 range-picker cases across both languages, both themes and four widths, plus four daylight-saving cases. With an interval request held open, focus remained on the original selector through loading and recovery. The bounded resolution suite passed 32 API/native cases. All four canonical Cost capture pairs repeated byte for byte. [Verification](verification.json)

The interval control and legend now occupy the chart heading. The 17 recorded bar heights matched the prior build. At 1672 × 941 the unmasked whole-image difference against the reference moved from 16.01591 to 16.02447 and the trend panel from 24.87362 to 24.92999, on a 0–255 scale. The pricing coverage line remains readable alongside the scoped History and chart-data controls. [Compiled Cost screenshot](cost.png)
