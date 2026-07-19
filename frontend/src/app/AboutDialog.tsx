import { useEffect, useRef, useState } from 'react'

import { loadWasmEngine } from '../emulator/wasmLoader'
import { Button } from '../ui/Button'
import { APP_NAME, APP_TAGLINE, appTitle } from './meta'
import { useAppStore } from './store'

/** Help/about dialog (native <dialog>, so Esc/backdrop behavior is free). */
export function AboutDialog() {
  const open = useAppStore((s) => s.aboutOpen)
  const setAboutOpen = useAppStore((s) => s.setAboutOpen)
  const ref = useRef<HTMLDialogElement>(null)
  const [engineStatus, setEngineStatus] = useState('checking…')

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    if (open) {
      void loadWasmEngine().then((result) => {
        setEngineStatus(
          result.ok ? `${result.engine.version()} (wasm)` : result.reason,
        )
      })
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="about-dialog"
      onClose={() => setAboutOpen(false)}
      aria-labelledby="about-title"
    >
      <div className="about-chip" aria-hidden="true">
        <span>WM</span>
      </div>
      <h2 id="about-title">{appTitle(__APP_VERSION__)}</h2>
      <p>{APP_TAGLINE}</p>
      <p className="about-detail">
        {APP_NAME} lets you build a CPU from visual blocks, define its
        instruction set, write assembly for it, and run programs in an emulated
        debugger - entirely in your browser, with everything exportable as JSON.
      </p>
      <p className="about-detail">
        Open source under the MIT license. Developed by ApfelTeeSaft
      </p>
      <p className="about-detail" data-testid="engine-status">
        Emulator engine: {engineStatus}
      </p>
      <div className="about-actions">
        <Button variant="solid" onClick={() => setAboutOpen(false)} autoFocus>
          Close
        </Button>
      </div>
    </dialog>
  )
}
