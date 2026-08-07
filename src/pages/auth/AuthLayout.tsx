import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { Logo } from '../../components/layout/Logo'

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-7xl items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className={wide ? 'w-full max-w-2xl' : 'w-full max-w-md'}
      >
        <div className="mb-7 text-center">
          <Link to="/" className="inline-block">
            <Logo />
          </Link>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          {subtitle && <p className="mt-2 text-sm text-zinc-600">{subtitle}</p>}
        </div>

        <div className="rounded-card border border-zinc-200/80 bg-white p-6 shadow-soft sm:p-8">
          {children}
        </div>

        {footer && <div className="mt-5 text-center">{footer}</div>}
      </motion.div>
    </div>
  )
}
