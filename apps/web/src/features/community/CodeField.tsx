import { fieldClass } from "./styles";

/** The input for a 6-digit code from an email. */
export function CodeField(props: {
  label: string;
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <div>
      <label htmlFor="email-code" className="text-sm font-medium text-slate-300">
        {props.label}
      </label>
      <input
        id="email-code"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        className={`${fieldClass} text-center font-mono !text-2xl tracking-[0.4em]`}
      />
    </div>
  );
}
