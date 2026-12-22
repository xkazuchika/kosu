import type { ReactNode } from "react";
import { Link } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

export function SectionHeading({
  description,
  title,
}: {
  description: string;
  title: string;
}) {
  return (
    <div>
      <h2 className="text-lg font-semibold tracking-tight text-slate-950">
        {title}
      </h2>
      <p className="text-sm text-slate-600">{description}</p>
    </div>
  );
}

export function SummaryCard({
  children,
  icon,
  label,
  to,
}: {
  children: ReactNode;
  icon?: ReactNode;
  label: string;
  to?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <span className="inline-flex items-center gap-2">
            {icon ? (
              <span className="text-indigo-600" aria-hidden>
                {icon}
              </span>
            ) : null}
            {to ? (
              <Link className="hover:text-indigo-700" to={to}>
                {label}
              </Link>
            ) : (
              label
            )}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
