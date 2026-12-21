import { useRef, useState } from 'react';
import { getTemplateUrl } from '../api/client.js';

export default function UploadBox({ onUpload, busy, rateLimited = false }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  return (
    <section className="upload-card" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files?.[0]; if (dropped && /\.(csv|xlsx)$/i.test(dropped.name)) setFile(dropped); }}>
      <div><h2>Upload site data</h2><p>CSV or Excel file with your sites' daily records.</p><details className="help-details"><summary>How to prepare your file</summary><p>Start from the template and keep its column names exactly as they are. Add one row per site for each day. Each site needs at least 7 days of data; 14 or more gives better results.</p></details></div>
      <div className="upload-controls">
        <input ref={inputRef} type="file" accept=".csv,.xlsx" aria-label="Choose a CSV or XLSX file" onChange={(event) => setFile(event.target.files?.[0] || null)} />
        <button className="button-primary" disabled={!file || busy || rateLimited} onClick={() => { if (file) onUpload(file); setFile(null); if (inputRef.current) inputRef.current.value = ''; }}>{busy ? 'Checking…' : 'Check risk'}</button>
        <a className="template-link" href={getTemplateUrl()}>Download template</a>
      </div>
    </section>
  );
}
