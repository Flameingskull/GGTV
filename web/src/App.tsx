import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealth, type HealthResult } from './health';

type Status = { kind: 'checking' } | HealthResult;

interface AppProps {
  /** How the page asks for the server's health; tests pass their own. */
  loadHealth?: () => Promise<HealthResult>;
  /** The clock the "Checked at" time is read from; tests pass their own. */
  now?: () => Date;
}

const CHECK_FAILED = "This page couldn't check the GGTV server. Try again in a moment.";

function systemClock(): Date {
  return new Date();
}

/**
 * When a check finished, as people read it, in the browser's own language and clock: "14:05" today, "Mon 27 Oct,
 * 14:05" on an earlier day, with the year added when it isn't this year. `locale` is for tests.
 */
export function formatCheckedAt(when: Date, today: Date, locale?: string): string {
  if (when.toDateString() === today.toDateString()) {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(when);
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: when.getFullYear() === today.getFullYear() ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(when);
}

// The GUI's first page (#11): what GGTV is, and whether its server is running. It uses only the server's HTTP API.
export function App({ loadHealth = fetchHealth, now = systemClock }: AppProps) {
  const [status, setStatus] = useState<Status>({ kind: 'checking' });
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  // True while a check runs: a second one never starts on top of it (the button, or the tab coming back).
  const running = useRef(false);

  const check = useCallback(() => {
    if (running.current) {
      return;
    }
    running.current = true;
    setStatus({ kind: 'checking' });
    const finish = (result: HealthResult) => {
      running.current = false;
      setCheckedAt(now());
      setStatus(result);
    };
    loadHealth().then(finish, () => finish({ kind: 'problem', message: CHECK_FAILED }));
  }, [loadHealth, now]);

  // Checks when the page opens, and again whenever the viewer comes back to its tab.
  useEffect(() => {
    check();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        check();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [check]);

  return (
    <main className="page">
      <h1>GGTV</h1>
      <p className="lead">
        Continuation channels for Jellyfin. GGTV turns what each viewer has started but not finished into channels in
        Jellyfin&apos;s Live TV guide. Each channel plays on in order, and moves forward only while someone is watching.
      </p>
      <section className="panel" aria-labelledby="server-heading">
        <h2 id="server-heading">Server</h2>
        {/* Always on the page, so screen readers announce each result as it changes. */}
        <div role="status" aria-live="polite">
          {status.kind === 'checking' && <p>Checking the server now.</p>}
          {status.kind === 'ok' && <p className="ok">Running, version {status.version}.</p>}
          {status.kind === 'problem' && (
            <p className="problem" role="alert">
              {status.message}
            </p>
          )}
          {status.kind !== 'checking' && checkedAt && (
            <p className="note">Checked at {formatCheckedAt(checkedAt, now())}.</p>
          )}
        </div>
        {/* aria-disabled, not disabled: the button keeps keyboard focus while a check runs, and check() ignores it. */}
        <button type="button" onClick={check} aria-disabled={status.kind === 'checking'}>
          Check again
        </button>
      </section>
      <p className="note">
        This release installs the GGTV service and shows that it is healthy. Connecting to Jellyfin and building
        channels come in later releases.
      </p>
    </main>
  );
}
