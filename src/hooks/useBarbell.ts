import { useEffect, useState } from "react";
import {
  BARBELL_EVENT,
  readBarbell,
  saveBarbell,
  type Barbell,
} from "@/lib/barbell";

/** The bar and plates on this device, kept current when another screen changes them. */
export function useBarbell(): [Barbell, (change: Partial<Barbell>) => void] {
  const [barbell, setBarbell] = useState(readBarbell);
  useEffect(() => {
    const refresh = () => setBarbell(readBarbell());
    window.addEventListener(BARBELL_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(BARBELL_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return [barbell, saveBarbell];
}
