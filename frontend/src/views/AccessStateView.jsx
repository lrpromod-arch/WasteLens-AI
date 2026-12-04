import { Link } from 'react-router-dom';

export function ForbiddenView() {
  return <div className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-8 text-center"><h1 className="text-xl font-bold text-amber-900">Administrator access required</h1><p className="mt-2 text-sm text-amber-800">Your account is authenticated but does not have permission to view this area.</p><Link to="/" className="mt-5 inline-block font-semibold text-amber-900 underline">Return to Capture &amp; Log</Link></div>;
}

export default ForbiddenView;