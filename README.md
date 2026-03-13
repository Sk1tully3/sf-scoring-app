# Account Fit Workbench

Small React app for importing account data, scoring account fit, and reviewing transparent heuristics for Augment sales outreach.

## Quick start

- `npm install`
- `npm run dev`
- Open the local Vite URL and click `Load sample import dataset`

## Fast reviewer flow

1. Start the app with `npm run dev`.
2. In **CSV upload**, click `Load sample import dataset`.
3. Confirm the app switches to **Imported dataset** and shows a ranked account list.
4. Click the top-ranked row to inspect the composite score, theme evidence, and suggested next step.
5. Use `Demo view` to compare the built-in demo queue with the imported sample flow.

## Verification

- `npm run test:verification`
- `npm run lint`
- `npm run build`

The bundled sample import exercises the same CSV normalization and scoring path used for uploaded files.
