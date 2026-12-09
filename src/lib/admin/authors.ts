/**
 * Short author label of a question or case chip: "Amine Benali" → "Amine B.", a single
 * word as is, no name → the email's local part.
 */
export function authorName(user: { name: string | null; email: string }): string {
  const words = (user.name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return user.email.split("@")[0] ?? user.email;
  if (words.length === 1) return words[0];
  return `${words[0]} ${words[words.length - 1].charAt(0).toUpperCase()}.`;
}
