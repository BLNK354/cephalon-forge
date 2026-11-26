/** Problems found during an import. Errors block publication; the rest go in the report. */
export interface ImportIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
}

export class IssueLog {
  readonly items: ImportIssue[] = [];

  error(code: string, message: string) {
    this.items.push({ severity: "error", code, message });
  }
  warn(code: string, message: string) {
    this.items.push({ severity: "warning", code, message });
  }
  info(code: string, message: string) {
    this.items.push({ severity: "info", code, message });
  }

  get errors() {
    return this.items.filter((i) => i.severity === "error");
  }
}
