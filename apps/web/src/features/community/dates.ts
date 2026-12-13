const format = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export const formatDate = (millis: number) => format.format(millis);
