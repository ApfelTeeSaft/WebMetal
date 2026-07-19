import type { ComponentPropsWithoutRef } from 'react'
import './ui.css'

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'solid' | 'ghost' | 'icon'
}

export function Button({
  variant = 'ghost',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = ['btn', `btn-${variant}`, className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...rest} />
}
