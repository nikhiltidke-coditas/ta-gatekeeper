import { useEffect, useMemo, useState } from 'react'
import { api } from '../../api.js'
import { Modal } from './ui.jsx'

export const CSV_HEADER = 'name,email,phone,position,interviewer_name,interviewer_email,scheduled_at,duration_minutes'

function templateCsv() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(10, 0, 0, 0)
  return `${CSV_HEADER}\nJane Doe,jane@example.com,9876543210,Backend Engineer,Ravi Kumar,ravi@corp.test,${d.toISOString()},60\n`
}

export default function ImportCsv({ onClose, onImported }) {
  const [csv, setCsv] = useState('')
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const templateHref = useMemo(() => URL.createObjectURL(new Blob([templateCsv()], { type: 'text/csv' })), [])
  useEffect(() => () => URL.revokeObjectURL(templateHref), [templateHref])

  function onFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setFileName(f.name)
    const r = new FileReader()
    r.onload = () => setCsv(String(r.result || ''))
    r.onerror = () => setError('Could not read file')
    r.readAsText(f)
  }

  async function submit(e) {
    e.preventDefault()
    if (!csv.trim()) return setError('Choose a file or paste CSV text')
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const res = await api('/api/candidates/import', { method: 'POST', body: { csv } })
      setResult(res)
      if (res.created > 0) onImported?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const rows = csv.trim() ? csv.trim().split(/\r?\n/).length - 1 : 0

  return (
    <Modal title="Import candidates (CSV)" onClose={onClose} wide>
      <form onSubmit={submit}>
        <p className="small muted">Expected header (first line):</p>
        <pre className="ta-code">{CSV_HEADER}</pre>
        <p className="small muted">
          <code>scheduled_at</code> must be ISO-8601 (e.g. 2026-12-09T10:00:00Z). <code>duration_minutes</code> is optional.{' '}
          <a href={templateHref} download="candidates-template.csv">Download template</a>
        </p>
        <label>CSV file<input type="file" accept=".csv,text/csv" onChange={onFile} /></label>
        <label>…or paste CSV
          <textarea rows={6} value={csv} onChange={(e) => { setCsv(e.target.value); setFileName('') }} placeholder={CSV_HEADER} className="ta-mono" />
        </label>
        {csv.trim() && <p className="small muted">{fileName ? `${fileName}: ` : ''}{rows} data row{rows === 1 ? '' : 's'}</p>}
        {error && <div className="error">{error}</div>}
        {result && (
          <div>
            <div className={result.created > 0 ? 'success-msg' : 'error'}>Created {result.created} candidate{result.created === 1 ? '' : 's'}.</div>
            {result.errors?.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Line</th><th>Error</th></tr></thead>
                  <tbody>
                    {result.errors.map((er, i) => <tr key={i}><td>{er.line}</td><td>{er.error}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        <div className="row end ta-mt">
          <button type="button" className="btn ghost" onClick={onClose}>{result ? 'Close' : 'Cancel'}</button>
          <button className="btn primary" disabled={busy || !csv.trim()}>{busy ? 'Importing…' : 'Import'}</button>
        </div>
      </form>
    </Modal>
  )
}
