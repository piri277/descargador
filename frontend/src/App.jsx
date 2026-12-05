import { useState } from 'react';

const QUALITIES = [['best', 'máx'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']];

function App() {
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('video');
  const [quality, setQuality] = useState('best');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(null); // null = sin barra
  const [status, setStatus] = useState({ text: '', error: false });

  const fail = (text) => {
    setStatus({ text, error: true });
    setProgress(null);
    setLoading(false);
  };

  // El backend descarga en segundo plano; seguimos el progreso por SSE y al final el navegador baja el archivo directo (sin cargarlo en RAM)
  const handleDownload = async (e) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setProgress(0);
    setStatus({ text: 'bajando al servidor…', error: false });

    let response;
    try {
      const params = new URLSearchParams({ url, format, quality });
      response = await fetch(`/api/start?${params}`, { method: 'POST' });
    } catch {
      return fail('No se pudo conectar con el backend. ¿Está corriendo?');
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return fail(typeof data.detail === 'string' ? data.detail : 'Error en la descarga');
    }
    const { id } = await response.json();

    const events = new EventSource(`/api/progress/${id}`);
    events.onmessage = (msg) => {
      const job = JSON.parse(msg.data);
      if (job.state === 'downloading') setProgress(job.progress);
      if (job.state === 'processing') {
        setProgress(100);
        setStatus({ text: format === 'audio' ? 'convirtiendo a mp3…' : 'uniendo audio y video…', error: false });
      }
      if (job.state === 'error') {
        events.close();
        fail(job.error);
      }
      if (job.state === 'done') {
        events.close();
        const a = document.createElement('a');
        a.href = `/api/file/${id}`;
        a.click();
        setProgress(null);
        setLoading(false);
        setStatus({ text: 'listo. revisa tus descargas.', error: false });
        setTimeout(() => setStatus({ text: '', error: false }), 5000);
      }
    };
    events.onerror = () => {
      events.close();
      fail('Se perdió la conexión con el backend.');
    };
  };

  return (
    <main className="page">
      <header className="head">
        <h1 className="logo">piri<span>dwn</span></h1>
        <p className="tag">youtube · tiktok · lo que sea → tu disco</p>
      </header>

      <form className="form" onSubmit={handleDownload}>
        <label className="field-label" htmlFor="url">01 — enlace</label>
        <div className="url-row">
          <input
            id="url"
            className="url"
            type="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
            required
            autoComplete="off"
          />
          {url && !loading && (
            <button type="button" className="clear" onClick={() => { setUrl(''); setStatus({ text: '', error: false }); }} aria-label="Borrar enlace">
              borrar
            </button>
          )}
        </div>

        <fieldset className="group" disabled={loading}>
          <legend className="field-label">02 — formato</legend>
          <div className="seg">
            {[['video', 'video', '.mp4'], ['audio', 'audio', '.mp3']].map(([value, label, ext]) => (
              <label key={value} className="seg-opt">
                <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} />
                <span>{label}<small>{ext}</small></span>
              </label>
            ))}
          </div>
        </fieldset>

        {format === 'video' && (
          <fieldset className="group" disabled={loading}>
            <legend className="field-label">03 — calidad</legend>
            <div className="chips">
              {QUALITIES.map(([value, label]) => (
                <label key={value} className="chip">
                  <input type="radio" name="quality" value={value} checked={quality === value} onChange={() => setQuality(value)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <button type="submit" className="go" disabled={loading}>
          {loading ? (progress !== null ? `${Math.floor(progress)}%` : '…') : 'bajar'}
          <span aria-hidden="true">↓</span>
        </button>

        {progress !== null && (
          <div className="bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${progress}%` }} />
          </div>
        )}

        <p className={`status${status.error ? ' error' : ''}`} role="status" aria-live="polite">
          {status.text}
        </p>
      </form>

      <footer className="foot">hecho por piri · sin anuncios · sin límites</footer>
    </main>
  );
}

export default App;
