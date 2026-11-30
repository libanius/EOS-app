'use client'

/**
 * Câmera do scanner de produtos (STOCK-ROOT-001 §4.3, §4.8): leitura contínua,
 * só EAN-13, EAN-8, UPC-A e UPC-E. Diferente de `components/QRScanner.tsx`, não
 * para no primeiro código: cada leitura chama `onRead` e a câmera continua.
 *
 * As mesmas regras de ciclo de vida do QRScanner valem aqui: `html5-qrcode`
 * entra por import dinâmico (nunca no servidor) e só se para a câmera depois
 * que `start()` termina — parar no meio deixa o vídeo órfão no iPhone.
 */

import { useEffect, useRef } from 'react'

type Props = {
  onRead: (text: string, format: string | null) => void
  onError: () => void
  /** A lanterna existe nesta câmera? Recebe a função que liga e desliga. */
  onTorch: (toggle: ((on: boolean) => Promise<void>) | null) => void
}

const ELEMENT_ID = 'eos-product-reader'

export default function ScanCamera({ onRead, onError, onTorch }: Props) {
  const onReadRef = useRef(onRead)
  onReadRef.current = onRead
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const onTorchRef = useRef(onTorch)
  onTorchRef.current = onTorch

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let instance: any
    let startPromise: Promise<unknown> | null = null

    ;(async () => {
      try {
        const mod = await import('html5-qrcode')
        if (cancelled) return
        const F = mod.Html5QrcodeSupportedFormats
        instance = new mod.Html5Qrcode(ELEMENT_ID, {
          verbose: false,
          formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E],
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        })
        startPromise = instance.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: (w: number, h: number) => ({ width: Math.floor(w * 0.82), height: Math.floor(Math.min(h, w) * 0.42) }) },
          (text: string, result: { result?: { format?: { formatName?: string } } }) => {
            if (cancelled) return
            onReadRef.current(text, result?.result?.format?.formatName ?? null)
          },
          () => {}, // quadro sem código é o normal
        )
        await startPromise
        if (cancelled) {
          instance.stop().catch(() => {}).then(() => instance.clear?.()).catch(() => {})
          return
        }
        try {
          const torch = instance.getRunningTrackCameraCapabilities?.().torchFeature?.()
          onTorchRef.current(torch?.isSupported?.() ? (on: boolean) => torch.apply(on) : null)
        } catch {
          onTorchRef.current(null)
        }
      } catch {
        if (!cancelled) onErrorRef.current()
      }
    })()

    return () => {
      cancelled = true
      const inst = instance
      if (!inst || !startPromise) return
      startPromise.then(
        () => inst.stop().catch(() => {}).then(() => inst.clear?.()).catch(() => {}),
        () => {},
      )
    }
  }, [])

  return <div id={ELEMENT_ID} className="sc-reader" />
}
