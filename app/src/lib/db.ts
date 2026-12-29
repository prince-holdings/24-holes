interface Result {
  data: unknown[] | null;
  error: { message: string } | null;
}

// Updates blocked by RLS return 0 rows instead of an error
export function assertChanged({ data, error }: Result, message: string) {
  if (error) throw error;
  if (!data?.length) throw new Error(message);
}
