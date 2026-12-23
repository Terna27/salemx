import { useEffect, useState } from 'react';
import { request } from '../../../lib/api';

type Settings = { enabled: boolean; tracks: number; hourly: number };

export default function AudioSettings({ token }: { token: string }) {
  const [settings, setSettings] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let live = true;
    request<Settings>('/ads/audio-policy')
      .then(data => { if (live) setSettings(data); })
      .catch(() => { if (live) setMessage('Could not load music ad settings. Refresh to retry.'); });
    return () => { live = false; };
  }, []);
  if (!settings) return <p role="status">{message || 'Loading music ad settings…'}</p>;

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const updated = await request<Settings>('/admin/advertising/audio-policy', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      setMessage('Saved. Updated mobile players check for changes every minute while in use.');
    } catch {
      setMessage('Could not save music settings. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={e => { e.preventDefault(); void save(); }}>
    <fieldset disabled={busy} style={{ border: '1px solid #8886', borderRadius: 12, padding: 20, marginBlock: 20 }}>
      <legend>Music audio ads</legend>
      <label><input type="checkbox" checked={settings.enabled} onChange={e => {
        setSettings({ ...settings, enabled: e.target.checked });
        setMessage('');
      }} /> Play audio ads between songs</label>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBlock: 16 }}>
        {([['tracks', 'Completed songs between ads', 1, 20],
          ['hourly', 'Maximum audio ads per hour', 1, 20]] as const).map(([key, label, min, max]) =>
          <label key={key} style={{ display: 'grid', gap: 6 }}>
            {label} ({min}–{max})
            <input type="number" required min={min} max={max} step={1}
              value={Number.isNaN(settings[key]) ? '' : settings[key]}
              onChange={e => {
                setSettings({ ...settings, [key]: e.target.valueAsNumber });
                setMessage('');
              }} />
          </label>)}
      </div>
      <p><small>Global delivery limits and Premium exemptions still apply. Audio ads play without a skip button.</small></p>
      <button className="ad-btn ad-btn-primary" type="submit">{busy ? 'Saving…' : 'Save music settings'}</button>
      <output style={{ marginLeft: 12 }}>{message}</output>
    </fieldset>
  </form>;
}
