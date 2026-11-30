import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Front-camera QR scanner using native BarcodeDetector with lazy jsQR fallback.
 * Renders a mirrored video preview while decoding un-mirrored frames at ~10 FPS.
 */
export default function QrCameraScanner({ active, onScan, flashState = null }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastScanRef = useRef({ code: '', at: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(false);

  const stopStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      stopStream();
      return undefined;
    }

    let cancelled = false;

    async function startCamera() {
      setCameraError('');
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable. Ensure HTTPS or localhost, or use manual Order ID input.');
        setStarting(false);
        return;
      }

      try {
        const constraints = selectedDeviceId
          ? { video: { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
          : { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Populate camera list once permission is granted
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
          if (!cancelled) setDevices(videoInputs);
        } catch {
          // Ignore enumerateDevices failure
        }

        // Choose BarcodeDetector if qr_code is supported, else lazy-load jsQR
        let detector = null;
        let jsQR = null;

        if ('BarcodeDetector' in window) {
          try {
            const formats = await window.BarcodeDetector.getSupportedFormats();
            if (formats.includes('qr_code')) {
              detector = new window.BarcodeDetector({ formats: ['qr_code'] });
            }
          } catch {
            detector = null;
          }
        }

        if (!detector) {
          const mod = await import('jsqr');
          jsQR = mod.default;
        }

        setStarting(false);

        let lastFrameAt = 0;
        const scanLoop = async (now) => {
          if (cancelled) return;
          rafRef.current = requestAnimationFrame(scanLoop);

          if (now - lastFrameAt < 100) return; // ~10 FPS throttle
          lastFrameAt = now;

          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;

          if (canvas.width !== video.videoWidth) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          let decoded = '';
          try {
            if (detector) {
              const codes = await detector.detect(canvas);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                decoded = codes[0].rawValue.trim();
              }
            } else if (jsQR) {
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const res = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (res?.data) decoded = res.data.trim();
            }
          } catch {
            // Ignore transient frame decode error
          }

          if (decoded) {
            const ts = Date.now();
            const prev = lastScanRef.current;
            const cooldownMs = prev.code === decoded ? 1800 : 600;
            if (ts - prev.at >= cooldownMs) {
              lastScanRef.current = { code: decoded, at: ts };
              onScanRef.current?.(decoded);
            }
          }
        };

        rafRef.current = requestAnimationFrame(scanLoop);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera access or use manual Order ID input.'
              : 'No usable camera found. Use manual Order ID input or USB scanner.'
          );
          setStarting(false);
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, selectedDeviceId, stopStream]);

  const flashBorder =
    flashState === 'success'
      ? 'ring-4 ring-emerald-400 border-emerald-500'
      : flashState === 'duplicate'
      ? 'ring-4 ring-amber-400 border-amber-500'
      : flashState === 'not_found'
      ? 'ring-4 ring-rose-400 border-rose-500'
      : 'border-slate-300 dark:border-[#2D3E44]';

  return (
    <div className="space-y-2">
      <div className={`relative rounded-xl overflow-hidden border bg-slate-950 aspect-video max-h-56 w-full flex items-center justify-center transition-all ${flashBorder}`}>
        {!active ? (
          <div className="text-xs text-slate-400 px-4 text-center">Camera paused</div>
        ) : cameraError ? (
          <div className="text-xs text-rose-300 px-4 text-center">{cameraError}</div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
            {/* Scan target reticle */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-40 h-40 border-2 border-[#00C7B7]/80 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]" />
            </div>
            {starting && (
              <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center text-xs text-slate-200">
                Starting camera...
              </div>
            )}
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {devices.length > 1 && active && !cameraError && (
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">Camera:</label>
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="flex-1 text-xs rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-800 dark:text-slate-200 px-2 py-1"
          >
            <option value="">Default (Front Camera)</option>
            {devices.map((d, idx) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
