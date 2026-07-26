import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
export function Pagination({
  page,
  totalPages,
  total,
  onChange
}) {
  return <div className="flex items-center justify-between border-t border-border px-5 py-3">
      <p className="text-xs text-muted">
        <span className="tabular-nums text-ink">{total}</span> total
      </p>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={16} />
        </Button>
        <span className="text-xs tabular-nums text-muted">
          {page} / {totalPages}
        </span>
        <Button variant="ghost" size="icon" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          <ChevronRight size={16} />
        </Button>
      </div>
    </div>;
}