import type { ReactNode } from 'react'
import './ui.css'

export function PanelHeader({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <header className="panel-header">
      <h2 className="panel-header-title">{title}</h2>
      {children ? <div className="panel-header-actions">{children}</div> : null}
    </header>
  )
}
