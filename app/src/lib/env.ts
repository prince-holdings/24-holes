// Fail early with a clear message if a setting is missing
export function env(name: string): string {
  const value = import.meta.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}
