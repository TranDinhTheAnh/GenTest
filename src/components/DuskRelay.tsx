import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import './DuskRelay.css'

export interface DuskRelayProps {
  checked?: boolean
  defaultChecked?: boolean
  onChange?: (night: boolean) => void
  bend?: number
  variant?: 'showcase' | 'compact'
  ariaLabel?: string
  className?: string
}

export function DuskRelay({
  checked,
  defaultChecked = false,
  onChange,
  bend = 32,
  variant = 'showcase',
  ariaLabel = 'Night mode',
  className,
}: DuskRelayProps) {
  const [internalNight, setInternalNight] = useState(defaultChecked)
  const isControlled = checked !== undefined
  const night = isControlled ? checked : internalNight

  const handleToggle = () => {
    const next = !night
    if (!isControlled) {
      setInternalNight(next)
    }
    onChange?.(next)
  }

  const rootClassName = [
    'fg-duskrelay',
    variant === 'compact' ? 'fg-duskrelay--compact' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  if (variant === 'compact') {
    return (
      <div className={rootClassName}>
        <div className="world">
          <button
            className="pane"
            type="button"
            role="switch"
            aria-label={ariaLabel}
            aria-checked={night}
            onClick={handleToggle}
          >
            <div className="sky" style={{ opacity: night ? 1 : 0 }} aria-hidden="true" />
            <GlassOptic
              liquid
              tone={night ? 'dark' : 'light'}
              power={bend}
              blur={5}
              tint={night ? '#10172755' : 'rgb(219 234 254 / 45%)'}
            />
            <Sun aria-hidden="true" />
            <Moon aria-hidden="true" />
            <i aria-hidden="true" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={rootClassName}>
      <div className="world">
        <div className="sky" style={{ opacity: night ? 1 : 0 }} aria-hidden="true" />
        <button
          className="pane"
          type="button"
          role="switch"
          aria-label={ariaLabel}
          aria-checked={night}
          onClick={handleToggle}
        >
          <GlassOptic liquid power={bend} blur={5} tint="#10172755" />
          <Sun aria-hidden="true" />
          <Moon aria-hidden="true" />
          <i aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export default DuskRelay
