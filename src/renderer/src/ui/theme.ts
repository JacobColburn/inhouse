/**
 * Shared UI tokens — the values that were previously copy-pasted (and
 * drifting slightly) across NavBar/Hud/SettingsView/DevPanel/Overlays.
 */

export const PANEL_BG = 'rgba(18, 14, 30, 0.82)'
export const PANEL_BORDER = '1px solid rgba(255,255,255,0.12)'
export const PANEL_RADIUS = 12

export const TEXT_PRIMARY = '#ece6d9'
export const TEXT_SECONDARY = '#c3bbd6'
export const TEXT_MUTED = '#9a92ab'

export const FONT_UI = 'system-ui, sans-serif'
export const FONT_SERIF = 'Georgia, serif'
export const FONT_MONO = 'ui-monospace, monospace'

export const PANEL: React.CSSProperties = {
  background: PANEL_BG,
  border: PANEL_BORDER,
  borderRadius: PANEL_RADIUS
}

export const INPUT: React.CSSProperties = {
  background: 'rgba(0,0,0,0.3)',
  color: TEXT_PRIMARY,
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: 8,
  padding: '6px 10px',
  fontSize: 13,
  fontFamily: 'inherit'
}

export const BTN: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  color: TEXT_PRIMARY,
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: 8,
  padding: '5px 12px',
  fontSize: 12.5,
  cursor: 'pointer',
  fontFamily: FONT_UI
}

export const CARD: React.CSSProperties = {
  ...PANEL,
  padding: '8px 12px',
  color: TEXT_PRIMARY
}
