import { useState } from 'react';
import type { MotorcyclePolicy } from '../config/pilot';
import { api } from '../data/api';
import { formatTime } from '../domain/time';
import { useAction, useApiData, useNow } from '../hooks/useApi';
import { t } from '../i18n';
import { publicLink } from '../publicLink';

/** Controls for showing failure cases. Not part of Aike itself. */
export function DemoTools() {
  const now = useNow();
  const { data: settings } = useApiData(() => api.demo.getSettings(), []);
  const { run, pending } = useAction();
  const [status, setStatus] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const say = (msg: string) => setStatus(msg);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicLink());
      say(t.demo.linkCopied);
    } catch {
      say(t.demo.linkCopyFailed);
    }
  }

  return (
    <section className="demo-panel" aria-labelledby="demo-title">
      <div className="demo-panel-inner">
        <p className="demo-intro">
          <strong id="demo-title">{t.demo.title}.</strong> {t.demo.intro}
        </p>

        <div className="demo-group">
          <h2>
            <time>{t.demo.time(formatTime(now))}</time>
          </h2>
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.demo.advance(15))}>
            {t.demo.plus15}
          </button>
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void run(() => api.demo.advance(30))}>
            {t.demo.plus30}
          </button>
        </div>

        <div className="demo-group">
          <h2>{t.demo.connectionAndRiders}</h2>
          <button
            type="button"
            className="btn btn-secondary"
            aria-pressed={settings?.offline ?? false}
            disabled={pending || !settings}
            onClick={() => void run(() => api.demo.setOffline(!settings?.offline))}
          >
            {settings?.offline ? t.demo.restore : t.demo.drop}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            aria-pressed={settings?.allRidersBusy ?? false}
            disabled={pending || !settings}
            onClick={() => void run(() => api.demo.setAllBusy(!settings?.allRidersBusy))}
          >
            {settings?.allRidersBusy ? t.demo.unbusy : t.demo.busy}
          </button>
          {settings?.offline ? <p className="flush demo-state">{t.demo.offlineNow}</p> : null}
          {settings?.allRidersBusy ? <p className="flush demo-state">{t.demo.busyNow}</p> : null}
        </div>

        <fieldset className="demo-group">
          <legend>
            <h2>{t.demo.policy}</h2>
          </legend>
          {(['notice', 'block'] as MotorcyclePolicy[]).map((p) => (
            <label className="choice" key={p}>
              <input
                type="radio"
                name="motorcycle-policy"
                value={p}
                checked={settings?.motorcyclePolicy === p}
                disabled={pending || !settings}
                onChange={() => void run(() => api.demo.setMotorcyclePolicy(p))}
              />
              <span>{t.demo.policyNames[p]}</span>
            </label>
          ))}
        </fieldset>

        <div className="demo-group">
          <h2>{t.demo.shareAndReset}</h2>
          <button type="button" className="btn btn-secondary" onClick={() => void copyLink()}>
            {t.demo.copyLink}
          </button>
          {confirmReset ? (
            <>
              <p className="small">{t.demo.resetConfirm}</p>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={pending}
                  onClick={() =>
                    void run(async () => {
                      await api.demo.reset();
                      setConfirmReset(false);
                      say(t.demo.resetDone);
                      window.location.hash = '#/';
                    })
                  }
                >
                  {t.demo.reset}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirmReset(false)}>
                  {t.common.cancel}
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}>
              {t.demo.reset}
            </button>
          )}
        </div>

        <p className="demo-status" role="status">
          {status}
        </p>
      </div>
    </section>
  );
}
