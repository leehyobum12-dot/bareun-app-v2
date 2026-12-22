// shared/ui/EmptyState.jsx
import Button from './Button';
import { Soban } from './Dish';
export default function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <div className="card empty reveal">
      <Soban className="empty-soban" />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {actionLabel && <Button variant="ghost" onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}