import { Link } from "react-router-dom";
import Badge from "../../ui/Badge";
import Button from "../../ui/Button";
import Card from "../../ui/Card";
import EmptyState from "../../ui/EmptyState";
import Skeleton from "../../ui/Skeleton";

/** The three roles that best fit the evidence, with the server's own reason for each. */
export default function RoleMatches({ roles, hasEvidence, loading, error, onRetry }) {
  return (
    <section aria-label="Recommended roles" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-medium">Recommended roles</h2>
        {hasEvidence && <Link to="/app/plan" className="text-sm text-github-text underline underline-offset-4">Plan for a role</Link>}
      </div>
      {error ? (
        <EmptyState tone="error" title="Could not load recommendations" body={error}
                    action={<Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>} />
      ) : loading && !roles ? (
        <div className="grid gap-5 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : !hasEvidence || !roles?.length ? (
        <EmptyState title="No role matches yet" body="Roles are ranked by the skills your documents show. Add a source first." />
      ) : (
        <ol className="grid gap-5 md:grid-cols-3">
          {roles.slice(0, 3).map((role) => (
            <Card as="li" key={role.role} className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display font-medium">{role.role}</h3>
                <Badge>{Math.round(role.fit)}% fit</Badge>
              </div>
              <p className="text-sm leading-relaxed text-ink-soft">{role.reason}</p>
            </Card>
          ))}
        </ol>
      )}
    </section>
  );
}
