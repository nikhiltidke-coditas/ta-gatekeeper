const LABELS = {
  scheduled: 'Scheduled', checked_in: 'On-site', checked_out: 'Checked out', denied: 'Denied',
  no_show: 'No-show', cancelled: 'Cancelled', active: 'On-site', completed: 'Completed', overdue: 'Overdue',
}
export default function StatusPill({ status }) {
  return <span className={`pill pill-${status}`}>{LABELS[status] || status}</span>
}
