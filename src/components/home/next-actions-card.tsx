import type { NextAction } from "@/lib/next-actions";

/** いちばん急ぐものを大きく 1 つだけ見せ、残りは小さく並べる */
export function NextActionsCard({ actions }: { actions: NextAction[] }) {
  const [first, ...rest] = actions;

  return (
    <section className="next-actions no-print" aria-label="次にやること">
      <div className="next-actions__main">
        <div className="next-actions__copy">
          <p className="eyebrow">次にやること</p>
          <h2>{first ? first.title : "今やることはありません"}</h2>
          <p>{first ? first.detail : "勤務表も体制表もそろっています。"}</p>
        </div>
        {first ? (
          <a className="primary-button" href={first.href}>
            {first.linkLabel} →
          </a>
        ) : null}
      </div>

      {rest.length > 0 ? (
        <ul className="next-actions__rest" aria-label="そのあとにやること">
          {rest.map((action) => (
            <li key={action.key}>
              そのあと：<a href={action.href}>{action.title}</a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
