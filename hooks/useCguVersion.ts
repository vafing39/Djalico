import { CguVersionContext } from "@/contexts/cguVersionContext";
import { useContext } from "react";

export function useCguVersion() {
  const context = useContext(CguVersionContext);
  if (context === undefined) {
    throw new Error("useCguVersion must be used within a CguVersionProvider");
  }
  return context;
}
