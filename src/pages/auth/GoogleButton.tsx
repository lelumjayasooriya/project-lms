import { Button } from '../../components/ui'

export function GoogleButton({ onClick }: { onClick: () => void }) {
  return (
    <>
      <p className="flex items-center gap-3 text-xs text-zinc-500 before:h-px before:flex-1 before:bg-zinc-200 after:h-px after:flex-1 after:bg-zinc-200">
        or
      </p>
      <Button type="button" variant="secondary" fullWidth size="lg" onClick={onClick}>
        Continue with Google
      </Button>
    </>
  )
}
