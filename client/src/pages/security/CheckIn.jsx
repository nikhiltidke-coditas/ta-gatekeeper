import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, fmtDateTime } from '../../api.js'
import { ID_TYPES, validateId } from '../../idValidation.js'
import StatusPill from '../../components/StatusPill.jsx'
import Camera from './Camera.jsx'
import ReasonDialog from './ReasonDialog.jsx'

const STEPS = ['Details', 'Face photo', 'ID', 'Review']
const DURATIONS = [30, 45, 60, 90, 120]

function Stepper({ step }) {
  return (
    <ol className="sec-stepper">
      {STEPS.map((s, i) => (
        <li key={s} className={i === step ? 'current' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
          <span className="sec-step-num">{i < step ? '✓' : i + 1}</span>
          <span className="sec-step-label">{s}</span>
        </li>
      ))}
    </ol>
  )
}

function Detail({ label, children }) {
  return <div className="sec-detail"><span className="muted small">{label}</span><span>{children || '—'}</span></div>
}

export default function CheckIn() {
  const { candidateId } = useParams()
  const nav = useNavigate()
  const [candidate, setCandidate] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState(0)

  const [photo, setPhoto] = useState(null)
  const [idType, setIdType] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [idPhoto, setIdPhoto] = useState(null)
  const [serverResult, setServerResult] = useState(null) // { key, valid, message, masked }
  const [validating, setValidating] = useState(false)

  const [nameOk, setNameOk] = useState(false)
  const [faceOk, setFaceOk] = useState(false)
  const [consent, setConsent] = useState(false)
  const [duration, setDuration] = useState(60)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [denying, setDenying] = useState(false)

  useEffect(() => {
    let alive = true
    api(`/api/candidates/${candidateId}`)
      .then((c) => {
        if (!alive) return
        setCandidate(c)
        setDuration(c.duration_minutes || 60)
      })
      .catch((err) => alive && setLoadError(err.message))
    return () => { alive = false }
  }, [candidateId])

  const idCheck = useMemo(() => (idType && idNumber ? validateId(idType, idNumber) : null), [idType, idNumber])

  // Server validation only counts for the exact type+number it was run against.
  const idKey = `${idType}|${idNumber}`
  const serverId = serverResult?.key === idKey ? serverResult : null

  const durationOptions = useMemo(
    () => [...new Set([...DURATIONS, Number(candidate?.duration_minutes) || 60])].sort((a, b) => a - b),
    [candidate],
  )

  if (loadError) return <div className="sec-page"><div className="error">{loadError}</div><Link to="/security">← Back to arrivals</Link></div>
  if (!candidate) return <p className="muted">Loading candidate…</p>

  const eligible = candidate.status === 'scheduled'

  async function nextFromId() {
    setError('')
    setValidating(true)
    try {
      const r = await api('/api/id/validate', { method: 'POST', body: { idType, idNumber } })
      setServerResult({ ...r, key: idKey })
      if (r.valid) setStep(3)
      else setError(r.message || 'ID number is not valid')
    } catch (err) {
      setError(err.message)
    } finally {
      setValidating(false)
    }
  }

  async function allow() {
    setBusy(true)
    setError('')
    try {
      const v = await api('/api/visits/check-in', {
        method: 'POST',
        body: {
          candidateId: candidate.id, photo, idPhoto, idType, idNumber,
          durationMinutes: Number(duration), nameMatchConfirmed: nameOk && faceOk, consent,
        },
      })
      nav(`/badge/${v.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function deny(reason) {
    await api(`/api/candidates/${candidate.id}/deny`, { method: 'POST', body: { reason } })
    nav('/security')
  }

  const go = (s) => { setError(''); setStep(s) }
  const canNext = [eligible, !!photo, !!(idCheck?.valid && idPhoto), false][step]
  const canAllow = eligible && photo && idPhoto && serverId?.valid && nameOk && faceOk && consent && !busy
  const masked = serverId?.masked || idCheck?.masked

  return (
    <div className="sec-page sec-wizard">
      <div className="row between">
        <h2>Check in — {candidate.name}</h2>
        <Link to="/security" className="btn ghost sm">Cancel</Link>
      </div>
      <Stepper step={step} />

      <div className="card">
        {step === 0 && (
          <>
            <h3>Confirm candidate details</h3>
            <div className="sec-details">
              <Detail label="Name">{candidate.name}</Detail>
              <Detail label="Position">{candidate.position}</Detail>
              <Detail label="Interviewer">{candidate.interviewer_name}</Detail>
              <Detail label="Scheduled">{fmtDateTime(candidate.scheduled_at)}</Detail>
              <Detail label="Duration">{candidate.duration_minutes} min</Detail>
              <Detail label="Phone">{candidate.phone}</Detail>
              <Detail label="Email">{candidate.email}</Detail>
              <Detail label="Status"><StatusPill status={candidate.status} /></Detail>
            </div>
            {candidate.notes && <p className="small"><strong>Notes:</strong> {candidate.notes}</p>}
            {!eligible && <div className="error">This candidate cannot be checked in (status: {candidate.status}).</div>}
          </>
        )}

        {step === 1 && (
          <>
            <h3>Face photo</h3>
            <p className="muted small">Ask the candidate to look at the camera, remove sunglasses/caps.</p>
            <Camera value={photo} onChange={setPhoto} facingMode="user" label="Face photo" />
          </>
        )}

        {step === 2 && (
          <>
            <h3>Government ID</h3>
            <div className="sec-id-fields">
              <label>ID type
                <select value={idType} onChange={(e) => setIdType(e.target.value)}>
                  <option value="">Select…</option>
                  {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <label>ID number
                <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} disabled={!idType}
                  autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              </label>
            </div>
            {idCheck && (
              <div className={`sec-id-check ${idCheck.valid ? 'ok' : 'bad'}`} role="status">
                {idCheck.valid ? `✓ Valid format — will be stored as ${idCheck.masked}` : `✗ ${idCheck.message}`}
              </div>
            )}
            <h4>ID photo</h4>
            <p className="muted small">Capture the side of the ID showing the photo and name.</p>
            <Camera value={idPhoto} onChange={setIdPhoto} facingMode="environment" label="ID photo" />
          </>
        )}

        {step === 3 && (
          <>
            <h3>Review &amp; decide</h3>
            <div className="sec-compare">
              <figure><img src={photo} alt="Face" /><figcaption>Live photo</figcaption></figure>
              <figure><img src={idPhoto} alt="ID document" /><figcaption>ID photo</figcaption></figure>
            </div>
            <div className="sec-details">
              <Detail label="Registered name"><strong>{candidate.name}</strong></Detail>
              <Detail label="ID">{ID_TYPES.find((t) => t.value === idType)?.label} · {masked}</Detail>
              <Detail label="Interviewer">{candidate.interviewer_name}</Detail>
            </div>
            <div className="sec-checks">
              <label className="sec-check"><input type="checkbox" checked={nameOk} onChange={(e) => setNameOk(e.target.checked)} />
                Name on ID matches <strong>{candidate.name}</strong></label>
              <label className="sec-check"><input type="checkbox" checked={faceOk} onChange={(e) => setFaceOk(e.target.checked)} />
                Face matches ID photo</label>
              <label className="sec-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                Candidate consents to photo capture &amp; visitor policy</label>
            </div>
            <label className="sec-duration">Visit duration
              <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {durationOptions.map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
            </label>
          </>
        )}

        {error && <div className="error">{error}</div>}

        <div className="row between sec-wizard-nav">
          <button className="btn ghost" onClick={() => go(step - 1)} disabled={step === 0 || busy || validating}>← Back</button>
          {step < 2 && <button className="btn primary" onClick={() => go(step + 1)} disabled={!canNext}>Next →</button>}
          {step === 2 && (
            <button className="btn primary" onClick={nextFromId} disabled={!canNext || validating}>
              {validating ? 'Validating…' : 'Next →'}
            </button>
          )}
          {step === 3 && (
            <div className="row">
              <button className="btn danger" onClick={() => setDenying(true)} disabled={busy || !eligible}>Deny entry</button>
              <button className="btn success" onClick={allow} disabled={!canAllow}>{busy ? 'Checking in…' : 'Allow entry'}</button>
            </div>
          )}
        </div>
      </div>

      {denying && (
        <ReasonDialog title={`Deny entry — ${candidate.name}`} description="The TA team will be notified. Captured photos are discarded."
          confirmLabel="Deny entry" onSubmit={deny} onClose={() => setDenying(false)} />
      )}
    </div>
  )
}
