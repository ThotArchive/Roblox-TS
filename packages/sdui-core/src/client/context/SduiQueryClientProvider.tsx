import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { getSduiQueryClient } from "../../query/sduiQueryClient";

type SduiQueryClientProviderProps = {
  children: ReactNode;
};

export function SduiQueryClientProvider({ children }: SduiQueryClientProviderProps) {
  return <QueryClientProvider client={getSduiQueryClient()}>{children}</QueryClientProvider>;
}
