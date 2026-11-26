/**
 * Renders source text that contains value placeholders like |DURATION|.
 * The source doesn't give those values, so we show the placeholder name
 * clearly marked instead of inventing a number.
 */
export function GameText({ text }: { text: string }) {
  const parts = text.split(/(\|[A-Z_]+\|)/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = /^\|([A-Z_]+)\|$/.exec(part);
        if (!match) return <span key={i}>{part}</span>;
        const label = match[1]!.toLowerCase().replace(/_/g, " ");
        return (
          <abbr
            key={i}
            title="Value not included in the data source"
            className="rounded bg-slate-800 px-1 font-mono text-xs text-amber-200 no-underline"
          >
            {label}
          </abbr>
        );
      })}
    </>
  );
}
