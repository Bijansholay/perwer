import { useRef, useState } from 'react';
import { getTemplateUrl } from '../api/client.js';

export default function UploadBox({ onUpload, busy, rateLimited = false }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  return (
    <section className="upload-card" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files?.[0]; if (dropped && /\.(csv|xlsx)$/i.test(dropped.name)) setFile(dropped); }}>
      <div><p className="eyebrow">New assessment</p><h2>Upload daily site records</h2><p>CSV or Excel, up to the API's configured size limit.</p><details className="help-details"><summary>How to prepare your file</summary><p>Download the template to get the required column names. Keep those names exactly as shown; the uploader does not rename or guess columns. Add one dated daily record per site and use the date format expected by the API. Each site needs at least 7 days of history; 14 or more is best. Missing optional readings can reduce the quality of an assessment.</p></details></div>
      <div className="upload-controls">
        <input ref={inputRef} type="file" accept=".csv,.xlsx" aria-label="Choose a CSV or XLSX file" onChange={(event) => setFile(event.target.files?.[0] || null)} />
        <button className="button-primary" disabled={!file || busy || rateLimited} onClick={() => { if (file) onUpload(file); setFile(null); if (inputRef.current) inputRef.current.value = ''; }}>{busy ? 'Scoring…' : 'Score file'}</button>
        <a className="template-link" href={getTemplateUrl()}>Download CSV template</a>
      </div>
    </section>
  );
}
