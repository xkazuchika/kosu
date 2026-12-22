type EmptyStateProps = {
  actionLabel?: string;
  actionHref?: string;
  description: string;
  secondaryActionHref?: string;
  secondaryActionLabel?: string;
  title: string;
};

export function EmptyState({
  actionHref,
  actionLabel,
  description,
  secondaryActionHref,
  secondaryActionLabel,
  title,
}: EmptyStateProps) {
  return (
    <section className="rounded-sm border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
        {description}
      </p>
      {actionLabel ? (
        actionHref ? (
          <a
            className="mt-5 inline-flex rounded-sm bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
            href={actionHref}
          >
            {actionLabel}
          </a>
        ) : (
          <p className="mt-5 text-sm font-bold text-indigo-700">
            {actionLabel}
          </p>
        )
      ) : null}
      {secondaryActionHref && secondaryActionLabel ? (
        <p className="mt-4 text-sm">
          <a
            className="font-bold text-indigo-700 underline"
            href={secondaryActionHref}
          >
            {secondaryActionLabel}
          </a>
        </p>
      ) : null}
    </section>
  );
}
