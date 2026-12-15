import { useCallback, useEffect, useRef, useState } from 'react'

const TARGET_WIDTH = 640
const QUALITY = 0.8

// Draw a video frame or image onto a canvas ~640px wide and return a JPEG data URL.
function toJpeg(source, srcW, srcH) {
  const scale = Math.min(1, TARGET_WIDTH / srcW)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(srcW * scale)
  canvas.height = Math.round(srcH * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', QUALITY)
}

function fileToJpeg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try { resolve(toJpeg(img, img.naturalWidth, img.naturalHeight)) } catch (e) { reject(e) } finally { URL.revokeObjectURL(url) }
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')) }
    img.src = url
  })
}

// Webcam capture with file-input fallback. value = data URL | null; onChange(dataUrl | null).
// Camera tracks are stopped as soon as a photo is taken or the component unmounts.
export default function Camera({ value, onChange, facingMode = 'user', label = 'Photo' }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const genRef = useRef(0) // invalidates in-flight getUserMedia calls after stop/unmount
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
  const [camStatus, setStatus] = useState('starting') // starting | live | unavailable
  const [camError, setError] = useState('')
  const status = supported ? camStatus : 'unavailable'
  const error = supported ? camError : 'Camera not supported on this device/browser — upload a photo instead.'

  const stop = useCallback(() => {
    genRef.current += 1
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // Only sets state after awaiting the camera, so it is safe to call from an effect.
  const start = useCallback(async () => {
    stop()
    const gen = genRef.current
    if (!navigator.mediaDevices?.getUserMedia) return
    try {
      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 } }, audio: false })
      } catch (e) {
        if (e.name === 'NotAllowedError') throw e
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }
      if (gen !== genRef.current) { stream.getTracks().forEach((t) => t.stop()); return }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setStatus('live')
      setError('')
    } catch (e) {
      if (gen !== genRef.current) return
      stop()
      setStatus('unavailable')
      setError(e.name === 'NotAllowedError'
        ? 'Camera permission denied — upload a photo instead.'
        : 'Camera unavailable — upload a photo instead.')
    }
  }, [facingMode, stop])

  // Start camera when there is no photo yet; stop on unmount or once a photo exists.
  useEffect(() => {
    if (value) { stop(); return undefined }
    // start() only sets state after awaiting getUserMedia (external system sync).
    // oxlint-disable-next-line react/set-state-in-effect
    start()
    return stop
  }, [value, start, stop])

  // Attach the stream if the <video> mounted after the stream was obtained.
  useEffect(() => {
    const v = videoRef.current
    if (status === 'live' && v && streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current
      v.play().catch(() => {})
    }
  }, [status])

  function retry() {
    setStatus('starting')
    setError('')
    start()
  }

  function retake() {
    setStatus('starting')
    onChange(null)
  }

  function capture() {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    onChange(toJpeg(v, v.videoWidth, v.videoHeight))
    stop()
  }

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try { onChange(await fileToJpeg(file)) } catch (err) { setError(err.message) }
  }

  if (value) {
    return (
      <div className="cam">
        <img className="cam-view" src={value} alt={`${label} captured`} />
        <div className="row">
          <button type="button" className="btn" onClick={retake}>↺ Retake</button>
        </div>
      </div>
    )
  }

  return (
    <div className="cam">
      {status !== 'unavailable' && (
        <div className="cam-frame">
          <video ref={videoRef} className={`cam-view ${facingMode === 'user' ? 'mirror' : ''}`} playsInline muted autoPlay />
          {status === 'starting' && <div className="cam-overlay muted">Starting camera…</div>}
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <div className="row">
        {status === 'live' && <button type="button" className="btn primary" onClick={capture}>📸 Capture</button>}
        {status === 'unavailable' && supported && <button type="button" className="btn ghost" onClick={retry}>Try camera again</button>}
        <label className="btn ghost file-btn">
          Upload / use device camera
          <input type="file" accept="image/*" capture={facingMode === 'environment' ? 'environment' : 'user'} onChange={onFile} />
        </label>
      </div>
    </div>
  )
}
