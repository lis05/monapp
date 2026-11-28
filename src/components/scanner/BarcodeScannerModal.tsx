import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, Flashlight, Keyboard, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { triggerScanFeedback } from '../../services/feedback';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: {
      new (options?: { formats?: string[] }): NativeBarcodeDetector;
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  soundEnabled,
  hapticsEnabled,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const rafRef = useRef<number | null>(null);
  const latestPropsRef = useRef({ onDetected, soundEnabled, hapticsEnabled });
  latestPropsRef.current = { onDetected, soundEnabled, hapticsEnabled };

  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [showManual, setShowManual] = useState(false);

  const handleCode = (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.time < 1500) {
      return;
    }
    lastScanRef.current = { code, time: now };
    const { soundEnabled: snd, hapticsEnabled: hap, onDetected: cb } = latestPropsRef.current;
    triggerScanFeedback(snd, hap);
    cb(code);
  };

  useEffect(() => {
    if (!open) {
      setManualCode('');
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setTorchOn(false);
    setTorchSupported(false);

    const stopAll = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (controlsRef.current) {
        try {
          controlsRef.current.stop();
        } catch {
          // ignore
        }
        controlsRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const startScanner = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera API unavailable. Use manual barcode entry below.');
        setShowManual(true);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (!videoEl) return;

        videoEl.srcObject = stream;
        await videoEl.play();

        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
        if (caps && caps.torch) {
          setTorchSupported(true);
        }

        // Prefer native BarcodeDetector on Android Chrome
        let usedNative = false;
        if (window.BarcodeDetector) {
          try {
            const supported = window.BarcodeDetector.getSupportedFormats
              ? await window.BarcodeDetector.getSupportedFormats()
              : ['ean_13'];
            if (supported.includes('ean_13') || supported.includes('ean_8')) {
              const detector = new window.BarcodeDetector({
                formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'],
              });
              usedNative = true;
              let lastDetect = 0;
              const tick = async (ts: number) => {
                if (cancelled) return;
                if (ts - lastDetect > 160 && videoEl.readyState >= 2) {
                  lastDetect = ts;
                  try {
                    const barcodes = await detector.detect(videoEl);
                    const hit = barcodes.find((b) => b.rawValue);
                    if (hit?.rawValue) {
                      handleCode(hit.rawValue);
                    }
                  } catch {
                    // ignore transient frame errors
                  }
                }
                rafRef.current = requestAnimationFrame(tick);
              };
              rafRef.current = requestAnimationFrame(tick);
            }
          } catch {
            usedNative = false;
          }
        }

        if (!usedNative && !cancelled) {
          const hints = new Map();
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.UPC_A,
            BarcodeFormat.UPC_E,
            BarcodeFormat.CODE_128,
            BarcodeFormat.CODE_39,
          ]);
          const reader = new BrowserMultiFormatReader(hints, {
            delayBetweenScanAttempts: 180,
          });
          const controls = await reader.decodeFromStream(stream, videoEl, (result) => {
            if (result && !cancelled) {
              handleCode(result.getText());
            }
          });
          if (cancelled) {
            controls.stop();
          } else {
            controlsRef.current = controls;
          }
        }
      } catch {
        if (!cancelled) {
          setCameraError('Could not access camera. Check permissions or type barcode manually.');
          setShowManual(true);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if unsupported
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950 text-white flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-zinc-950/90 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-emerald-400" />
          <span className="font-semibold text-sm">Scan Product Barcode</span>
        </div>
        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              className={`p-2 rounded-xl border transition-colors ${
                torchOn
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300'
              }`}
              aria-label="Toggle flashlight"
            >
              <Flashlight className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
              showManual
                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Manual
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
          autoPlay
        />

        {/* Reticle Overlay */}
        {!cameraError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="w-72 h-44 sm:w-80 sm:h-48 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] relative">
              <div className="absolute inset-x-4 top-1/2 h-0.5 bg-emerald-400/80 animate-pulse" />
            </div>
            <p className="mt-5 text-xs font-medium text-zinc-200 bg-black/60 px-3 py-1.5 rounded-full">
              Point camera at EAN-13 / EAN-8 barcode
            </p>
          </div>
        )}

        {cameraError && (
          <div className="absolute inset-x-6 max-w-md mx-auto p-5 rounded-2xl bg-zinc-900/95 border border-zinc-800 text-center space-y-2">
            <p className="text-sm font-medium text-amber-300">{cameraError}</p>
            <p className="text-xs text-zinc-400">
              You can type any barcode (e.g. 5900512320102) in the manual entry box below.
            </p>
          </div>
        )}
      </div>

      {/* Manual Barcode Input Bar */}
      {(showManual || cameraError) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) {
              handleCode(manualCode);
              setManualCode('');
            }
          }}
          className="p-4 bg-zinc-900 border-t border-zinc-800 flex gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Enter barcode (e.g. 590...)"
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
            autoFocus={Boolean(cameraError)}
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold"
          >
            Lookup
          </button>
        </form>
      )}
    </div>
  );
}
