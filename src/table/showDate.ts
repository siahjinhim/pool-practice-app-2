/** A date with the month as a word, because 11/12 means different days in different countries. */
export const showDate = (date: string | Date): string =>
  new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
