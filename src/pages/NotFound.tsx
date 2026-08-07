import { ButtonLink } from '../components/ui'

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-7xl font-extrabold text-brand">404</p>
      <h1 className="mt-4 text-2xl font-bold text-ink">This page doesn't exist</h1>
      <p className="mt-2 text-sm text-zinc-600">
        The link may be broken, or the page may have been moved.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <ButtonLink to="/">Back to home</ButtonLink>
        <ButtonLink to="/courses" variant="secondary">
          Browse courses
        </ButtonLink>
      </div>
    </div>
  )
}
