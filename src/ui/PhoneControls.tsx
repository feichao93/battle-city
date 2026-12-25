import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { phones, service, type PhoneSeat, type PhoneStatus } from '../input/phone'
import PixelText, { textWidth } from './pixel/PixelText'
import type { Route } from './router'
import { useUIStore } from './store'
import './phone.css'

const messages = {
  idle: 'Pair phone',
  connecting: 'Connecting...',
  invite: 'Scan to join',
  paired: 'Paired',
  dropped: 'Phone offline',
  reconnecting: 'Reconnecting...',
  failed: 'Connection failed',
  expired: 'Room expired',
}

export default function PhoneControls({ route }: { route: Route }) {
  const cleared = useUIStore((s) => s.lastGame?.cleared)
  useEffect(() => {
    const mode = route.screen === 'gameover' ? (cleared ? 'cleared' : 'retry') : route.screen
    if (mode === 'title' || mode === 'choose' || mode === 'retry' || mode === 'cleared') {
      for (const seat of phones) seat.context(mode)
    }
  }, [route, cleared])
  useEffect(() => {
    const close = () => {
      for (const seat of phones) seat.close()
    }
    window.addEventListener('pagehide', close)
    return () => {
      window.removeEventListener('pagehide', close)
      close()
    }
  }, [])
  return (
    <div className="phone-bar" role="group" aria-label="Phone controls">
      {phones.map((seat) => (
        <PairButton
          key={seat.index}
          seat={seat}
          standby={seat.index === 1 && 'multi' in route && !route.multi}
        />
      ))}
    </div>
  )
}

function PairButton({ seat, standby }: { seat: PhoneSeat; standby: boolean }) {
  const status = useStore(seat.status)
  const { state } = status
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (state === 'paired') dialog.current?.close()
  }, [state])
  const cancel = () => {
    if (state === 'connecting' || state === 'invite') seat.close()
    setOpen(false)
  }
  const action =
    state === 'paired' ? seat.device + (standby ? ' STANDBY' : ' PAIRED') : messages[state]
  const canPair = state === 'idle' || state === 'failed' || state === 'expired'
  return (
    <div>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={seat.label + ' ' + action}
        aria-live="polite"
        onClick={(e) => {
          e.currentTarget.blur()
          setOpen(true)
          dialog.current?.showModal()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
        }}
      >
        <svg aria-hidden="true" width="100%" viewBox="0 0 144 24" style={{ display: 'block' }}>
          <PixelText x={72 - textWidth(seat.label) / 2} content={seat.label} fill={seat.color} />
          <PixelText x={72 - textWidth(action) / 2} y={16} content={action} />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-label={'Phone ' + seat.label}
        onClose={cancel}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {open && (
          <>
            <strong style={{ color: seat.color }}>
              {seat.label} / {seat.device}
            </strong>
            <p role="status">{messages[state]}</p>
            {canPair && (
              <p>
                Controller+ relays connection details, controls and button input through
                controller.plus. Anyone with the code can play this seat. No account or app needed.
              </p>
            )}
            {seat.index === 1 && <p>P2 plays in 2 PLAYERS only.</p>}
            {state === 'invite' && <Invite status={status} />}
            {state === 'dropped' && <p>Return on the same phone to keep this seat.</p>}
            {state === 'paired' && !standby && <p>Use the D-pad to move. Hold FIRE to shoot.</p>}
            {canPair ? (
              <button onClick={() => void seat.connect()}>
                {state === 'idle' ? 'Connect' : 'Retry'}
              </button>
            ) : (
              state !== 'invite' &&
              state !== 'connecting' && (
                <button
                  onClick={() => {
                    seat.close()
                    dialog.current?.close()
                  }}
                >
                  Disconnect
                </button>
              )
            )}
            <button onClick={() => dialog.current?.close()}>
              {state === 'connecting' || state === 'invite' || canPair ? 'Cancel' : 'Back'}
            </button>
          </>
        )}
      </dialog>
    </div>
  )
}

function Invite({ status }: { status: Extract<PhoneStatus, { state: 'invite' }> }) {
  const [failed, setFailed] = useState(false)
  return (
    <>
      {status.qr && !failed ? (
        <img
          alt="Scan to pair phone"
          src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(status.qr)}
          onError={() => setFailed(true)}
        />
      ) : (
        status.url.startsWith(service + '/') && (
          <a href={status.url} target="_blank" rel="noreferrer">
            Open phone link
          </a>
        )
      )}
      {status.code && (
        <p>
          controller.plus · <b>{status.code}</b>
        </p>
      )}
    </>
  )
}
