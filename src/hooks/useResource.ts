import { useEffect, useReducer, useState } from "react";
import { describeError } from "../format";

export function useResource<T>(read: () => Promise<T>) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  const [revision, reload] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    let cancelled = false;
    void read().then(
      (data) => {
        if (!cancelled) setResult({ data });
      },
      (error: unknown) => {
        if (!cancelled) setResult({ error: describeError(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [read, revision]);

  return { ...result, reload };
}
