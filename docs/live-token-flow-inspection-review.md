# Live token-flow inspection

The Live chart now shows a crosshair and an interval readout when the
pointer enters the plot. Focus the plot and use Left or Right to move
between minute buckets, Home or End for the endpoints, and Escape to
dismiss the readout. The focused readout announces the selected interval and
values. Partial-minute intervals show seconds and intervals below one second show milliseconds. The chart data table remains
available.

The readout shows stored total, input including cache and output for the
same timestamps used by the plotted API data. Missing minutes display a
dash. Recorded zero is visible as zero. Unknown components retain their
unknown state. Reading a value does not issue a request or advance the live
scope.

The fixture exercises the baseline data, zero totals, unknown component
gaps and an empty window. The existing freeze/resume and visibility checks
retain their normal coverage. The concept defines the visual layout of the
Live dashboard. Its example curves and sample values differ from the
figures produced by the observed fixture.

- [Live chart with keyboard inspection](../tmp/fidelity235/live372-interval/live-inspected-plot.png)
- [Partial-minute interval](../tmp/fidelity235/live372-interval/live-inspected-partial.png)

The compiled web build and focused browser suite passed. The four
language/theme combinations each exercised baseline, diagnostic and empty
fixtures, and the four unmasked capture pairs passed. The English dark
concept-size capture repeated byte for byte. With inspection closed,
69 pixels differed from the preceding capture by one RGB channel level
at most. [Browser evidence](live-token-flow-inspection-verification.json)
