import { useQuery } from "@tanstack/react-query";
import type { CogniteClient } from "@cognite/sdk";

export function useSpaces(client: CogniteClient | null) {
  return useQuery({
    queryKey: ["spaces"],
    queryFn: async () => {
      if (!client) {
        throw new Error("Cognite client not available");
      }

      const spaces = await client.spaces
        .list({
          includeGlobal: false,
          limit: 1000,
        })
        .autoPagingToArray();

      return spaces.map((space) => space.space);
    },
    enabled: !!client,
    staleTime: 10 * 60 * 1000, // 10 minutes
  });
}
