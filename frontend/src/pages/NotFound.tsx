import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'

export default function NotFound() {
  return <EmptyState title="This page does not exist" action={<Link to="/" className="btn-cyan">Go to overview</Link>}>The link may be old or mistyped.</EmptyState>
}
