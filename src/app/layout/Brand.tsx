import { Link } from 'react-router'

export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-md font-semibold tracking-tight">
      <img src="/favicon.svg" alt="" className="size-7" />
      <span>Ascend</span>
    </Link>
  )
}
