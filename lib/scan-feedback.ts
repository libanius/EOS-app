/**
 * Aviso de leitura do scanner (STOCK-ROOT-001 v1.6 §4.8, D-253): bip e vibração curta.
 * Só roda no navegador. A moldura verde fica na folha (ScannerSheet).
 */

let ctx: AudioContext | null = null

function audioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  return window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    || null
}

/**
 * Libera o som. Tem de ser chamada dentro de um toque da pessoa (o Safari do iPhone
 * só toca áudio da web depois disso). Pode ser chamada várias vezes.
 */
export function primeScanAudio(): void {
  try {
    const Ctor = audioCtor()
    if (!Ctor) return
    if (!ctx) ctx = new Ctor()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* segue mudo */ })
    // Um som vazio, dentro do toque, destrava o áudio no Safari mais antigo.
    const buf = ctx.createBuffer(1, 1, 22050)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.connect(ctx.destination)
    src.start(0)
  } catch { /* sem som, segue */ }
}

function playBeep(): void {
  try {
    const Ctor = audioCtor()
    if (!Ctor) return
    if (!ctx) ctx = new Ctor()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* segue mudo */ })
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = 1320
    g.gain.setValueAtTime(0.12, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.12)
  } catch { /* sem som, segue */ }
}

let hapticLabel: HTMLLabelElement | null = null

/** O toque leve do iOS 18+: alternar um interruptor (`<input type="checkbox" switch>`). */
function iosHaptic(): void {
  try {
    if (typeof document === 'undefined') return
    if (!hapticLabel || !hapticLabel.isConnected) {
      const label = document.createElement('label')
      label.setAttribute('aria-hidden', 'true')
      label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9999px;top:0'
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      input.tabIndex = -1
      label.appendChild(input)
      document.body.appendChild(label)
      hapticLabel = label
    }
    hapticLabel.click()
  } catch { /* sem vibração, a moldura avisa */ }
}

function vibrate(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(40)
      return
    }
  } catch { /* cai para o iPhone */ }
  iosHaptic()
}

/** Bip curto + vibração curta para uma leitura que contou. */
export function scanFeedback(): void {
  playBeep()
  vibrate()
}

/** Remove o interruptor escondido (ao fechar a folha). */
export function disposeScanFeedback(): void {
  try { hapticLabel?.remove() } catch { /* nada */ }
  hapticLabel = null
}
