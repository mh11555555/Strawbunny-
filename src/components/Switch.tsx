export default function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      style={{ width: 52, height: 32, borderRadius: 999, border: 0, background: on ? 'var(--pink)' : 'var(--line2)', position: 'relative', flex: 'none' }}>
      <span style={{ position: 'absolute', top: 4, left: on ? 24 : 4, width: 24, height: 24, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
    </button>
  )
}
