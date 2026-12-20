[![make.fun](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f) [![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/tungviperls-rgb/log-secret-redactor-v5/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f) [![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/tungviperls-rgb/log-secret-redactor-v5/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

# log-secret-redactor-v5

Fast Node.js log secret redactor for the make.fun bounty
https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f

Reads `/input/<id>.in` (or `$MAKEFUN_INPUT_DIR`, falling back to stdin
locally) and writes `/output/<id>.out` (or `$MAKEFUN_OUTPUT_DIR`),
applying these replacements strictly in order:

1. `(sk|pk|mfk)_[A-Za-z0-9_-]{12,}` -> `[KEY]`
2. `[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}` -> `[EMAIL]`
3. `\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b` -> `[CARD]`

## How it is fast

- Input is processed as a latin1 string, so every byte maps to exactly
  one char code and arbitrary bytes round-trip unchanged.
- Tokens and cards are single native regex replaces, skipped entirely
  when a cheap pre-check (`indexOf('_')`, a `\d{4}` test) proves they
  cannot occur.
- Emails are found by a regex anchored on `@` for the domain part plus
  a short backwards expansion of the local part, avoiding the full
  email regex's backtracking on ordinary log text while reproducing
  its matches exactly.
- Output is built with string concatenation (V8 rope strings), so
  unchanged spans are referenced rather than copied until the final
  write.

## Run

```sh
node main.mjs
```

`main.ts` is a thin shim that imports `main.mjs`.
