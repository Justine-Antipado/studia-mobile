import { useState } from 'react';
import { formatNumber } from '../../../core/logic/format';

const MAX = 1_000_000;

/** Same rule admin_save_settings enforces (migration 040): a whole number from 1 to 1,000,000. */
function check(raw) {
  if (!/^\d+$/.test(raw.trim())) return 'Enter a whole number.';
  const n = Number(raw);
  if (n < 1 || n > MAX) return `Enter a number from 1 to ${formatNumber(MAX)}.`;
  return null;
}

/**
 * Edits settings.ai.daily_request_limit: the campus-wide number of AI requests per day (Asia/Manila)
 * that reserve_ai_request allows before refusing every AI call until midnight (migration 053).
 */
export default function DailyLimitForm({ limit, usedToday, onSave }) {
  const [value, setValue] = useState(String(limit));
  const [shownLimit, setShownLimit] = useState(limit);
  const [busy, setBusy] = useState(false);

  // A save (or a live refresh after another tab saved) changed the stored limit: show the new one.
  if (limit !== shownLimit) {
    setShownLimit(limit);
    setValue(String(limit));
  }

  const error = check(value);
  const next = error ? null : Number(value);
  const changed = next !== null && next !== limit;
  const stopsNow = changed && next <= usedToday;

  const submit = async (e) => {
    e.preventDefault();
    if (!changed || busy) return;
    setBusy(true);
    try {
      await onSave(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="limit-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Requests per day</span>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX}
          step={1}
          value={value}
          disabled={busy}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
        />
        {error && value !== '' && <small className="field-error">{error}</small>}
        {stopsNow && (
          <small className="field-error">
            {formatNumber(usedToday)} requests were already used today, so AI answers stop right away until midnight.
          </small>
        )}
      </label>
      <button type="submit" className="btn btn-primary" disabled={!changed || busy}>
        {busy ? 'Saving…' : 'Save limit'}
      </button>
    </form>
  );
}
