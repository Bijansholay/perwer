import { useRef, useState } from 'react';
import { getTemplateUrl } from '../api/client.js';

export default function UploadBox({ onUpload, busy }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  return (
    <section className="upload-card">
      <div><p className="eyebrow">New assessment</p><h2>Upload daily site records</h2><p>CSV or Excel, up to the API's configured size limit.</p></div>
      <div className="upload-controls">
        <input ref={inputRef} type="file" accept=".csv,.xlsx" onChange={(event) => setFile(event.target.files?.[0] || null)} />
        <button className="button-primary" disabled={!file || busy} onClick={() => file && onUpload(file)}>{busy ? 'Scoring…' : 'Score file'}</button>
        <a className="template-link" href={getTemplateUrl()}>Download CSV template</a>
      </div>
    </section>
  );
}
